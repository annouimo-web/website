import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { localGallery } from './gallery-local.mjs';

test('静态产物按运行环境隔离', async () => {
  async function appText(directory) {
    const files = await readdir(directory, { recursive:true });
    const selected = files.filter(path => /\.(html|js)$/.test(path));
    return (await Promise.all(selected.map(file => readFile(directory + '/' + file,'utf8')))).join('\n');
  }
  const [publicApp, adminApp, preview] = await Promise.all(['dist/public','dist/admin','dist/preview'].map(appText));
  for (const app of [publicApp, adminApp]) {
    assert.doesNotMatch(app, /annouimo-gallery-preview-v2|整理科学哲学相关作品|模拟数据保存在当前浏览器/);
  }
  assert.doesNotMatch(publicApp, /data-maintenance|data-collection-edit|reviewSecret|\/api\/gallery\/overview/);
  assert.doesNotMatch(adminApp, /data-samples|读取 9 篇|data-public-gallery/);
  const adminHome = await readFile('dist/admin/gallery/index.html', 'utf8');
  const template = adminHome.match(/<template[^>]*data-progress-template[^>]*>[\s\S]*?<\/template>/)?.[0];
  assert.ok(template, 'home progress template exists');
  assert.doesNotMatch(template, /<script\b/, 'progress control registration must not wait for template insertion');
  assert.match(preview, /annouimo-gallery-preview-v2/);
  assert.doesNotMatch(preview, /\/api\/gallery\//);
});

test('Browser → Website Workers → Gallery RPC → 隔离 D1 / 模拟 GitHub', { timeout: 90000 }, async t => {
  const local = await localGallery();
  let browser;
  t.after(async () => {
    try { await browser?.close(); }
    finally { await local.close(); }
  });
  const { adminOrigin, publicOrigin, adminWorker, db, github, token, sign } = local;
  browser = await chromium.launch({ headless:true });
  const page = await browser.newPage({ viewport:{ width:390,height:844 }, extraHTTPHeaders:{ 'Cf-Access-Jwt-Assertion':token } });
  const publicPage = await browser.newPage();
  const errors = [];
  for (const target of [page,publicPage]) target.on('pageerror', error => errors.push(error.message));
  const detail = adminOrigin + '/gallery/work/?id=legacy-a';
  const home = adminOrigin + '/gallery/';
  const maintenance = adminOrigin + '/gallery/maintenance/';
  const endpoint = '/api/gallery/';
  const text = async (locator, value) => {
    await locator.filter({ hasText:value }).waitFor();
  };
  const row = async (query, ...params) => (await db.prepare(query).bind(...params).first());
  const readTitle = async () => (await row('SELECT title FROM works WHERE id = ?', 'legacy-a')).title;
  const outcome = title => page.getByText(title, { exact:true }).waitFor();
  const backup = async () => {
    await page.goto(maintenance);
    await page.locator('[data-backup]').click();
    const link = page.locator('[data-backup-result] a');
    await link.waitFor();
    return (await link.getAttribute('href')).split('/').at(-1);
  };
  const plan = (baseCommit, title, description = '修改合成标题') => ({
    formatVersion:1, baseCommit, description,
    works:{ update:[{ id:'legacy-a', title }] },
  });
  async function preview(input, { file = false } = {}) {
    await page.goto(maintenance);
    assert.equal(await page.locator('[data-samples]').count(),0);
    if (file) await page.locator('[data-file]').setInputFiles({ name:'test.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(input)) });
    else await page.locator('[data-plan]').fill(JSON.stringify(input));
    await page.locator('[data-preview]').click();
  }
  const confirm = () => page.locator('[data-confirm]').click();

  await t.test('Access 签名、授权身份、有效期、域名和防跨站', async () => {
    const fetchAdmin = (path, jwt, options = {}) => fetch(adminOrigin + path, {
      ...options, headers:{ ...(jwt ? { 'Cf-Access-Jwt-Assertion':jwt }:{}), ...options.headers },
    });
    for (const path of ['/gallery/', endpoint+'overview']) assert.equal((await fetchAdmin(path)).status,403);
    for (const jwt of [token.slice(0,-8)+'tampered', await sign({ aud:'other' }), await sign({ iss:'https://elsewhere.cloudflareaccess.com' }),
      await sign({ exp:1 }), await sign({ email:'unlisted@example.test' })]) {
      assert.equal((await fetchAdmin(endpoint+'overview',jwt)).status,403);
    }
    assert.equal((await adminWorker.fetch('http://wrong-host.test/gallery/',{headers:{'Cf-Access-Jwt-Assertion':token}})).status,403);
    // A valid Access session issued more than 24 hours ago remains usable until exp.
    const iat = Math.floor(Date.now() / 1000) - 2 * 86400;
    const longSession = await sign({ iat, exp: '5m' });
    assert.equal((await fetchAdmin(endpoint+'overview',longSession)).status,200);
    const expiredSession = await sign({ iat, exp: Math.floor(Date.now() / 1000) - 1 });
    assert.equal((await fetchAdmin(endpoint+'overview',expiredSession)).status,403);
    const authorized = await fetchAdmin('/gallery/',token);
    assert.equal(authorized.status,200);
    assert.match(authorized.headers.get('cache-control'),/no-store/);
    const html = await authorized.text();
    const asset = html.match(/(?:src|href)="(\/_astro\/[^"]+\.(?:js|css))"/)?.[1];
    assert.ok(asset);
    const assetResponse = await fetchAdmin(asset,token);
    assert.equal(assetResponse.status,200);
    assert.equal(assetResponse.headers.get('cache-control'),'private, max-age=31536000, immutable');
    const deniedAsset = await fetchAdmin(asset);
    assert.equal(deniedAsset.status,403);
    assert.match(deniedAsset.headers.get('cache-control'),/no-store/);
    const read = async route => {
      const r = await fetchAdmin(endpoint+route,token);
      assert.equal(r.status,200);
      assert.match(r.headers.get('cache-control'),/no-store/);
      return r.json();
    };
    const homeView = await read('home');
    assert.deepEqual(homeView.works.map(w=>w.id).sort(),['legacy-a','legacy-private']);
    const workView = await read('work?id=legacy-a');
    assert.deepEqual(workView.works.map(w=>w.id),['legacy-a']);
    assert.equal(workView.experiences.length,1);
    const library = await read('library');
    assert.equal(library.works.length,3);
    assert.deepEqual(library.progressRecords,[]);
    const collections = await read('collections');
    assert.equal(collections.length,1);
    assert.equal('content' in collections[0],false);
    assert.equal((await read('collection?id=legacy-list')).collections.length,1);
    assert.deepEqual(await read('history?id=legacy-history'),[]);
    assert.equal((await fetchAdmin(endpoint+'work',token)).status,400);
    assert.equal((await fetchAdmin(endpoint+'home')).status,403);
    assert.equal((await fetch(publicOrigin+endpoint+'home')).status,404);
    assert.equal((await fetchAdmin(endpoint+'start',token)).status,405);
    const headers = { 'Content-Type':'application/json', 'X-Gallery-Request':'1' };
    for (const origin of [null, publicOrigin]) {
      const request = await fetchAdmin(endpoint+'start',token,{ method:'POST',body:'["legacy-a"]',
        headers:{ ...headers, ...(origin ? {Origin:origin}:{}) } });
      assert.equal(request.status,403);
    }
    const noCsrf = await fetchAdmin(endpoint+'start',token,{method:'POST',body:'["legacy-a"]',
      headers:{Origin:adminOrigin,'Content-Type':'application/json'}});
    assert.equal(noCsrf.status,403);
    assert.equal((await fetchAdmin(endpoint+'getOverview',token)).status,404);
    assert.equal((await fetch(publicOrigin+endpoint+'overview')).status,404);
    assert.equal((await fetch(publicOrigin+endpoint+'catalog',{method:'POST'})).status,405);
    const { works } = await (await fetch(publicOrigin+endpoint+'catalog')).json();
    assert.equal(works.length,1);
    assert.deepEqual(Object.keys(works[0]).sort(),['completed','id','previouslyCompleted','progress','title','typeId']);
  });

  await t.test('真实日常交互及 320/390/1280px 布局', async () => {
    for (const width of [320,390,1280]) {
      await page.setViewportSize({width,height:844});
      await publicPage.setViewportSize({width,height:844});
      await page.goto(home);
      await publicPage.goto(publicOrigin+'/gallery/');
      await publicPage.getByText('合成作品甲').waitFor();
      await page.getByText('仅收录的合成作品').waitFor();
      for (const view of [page,publicPage]) {
        assert.equal(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
      }
    }
    assert.equal(await publicPage.getByText('仅收录的合成作品').count(),0);
    await publicPage.getByRole('button',{name:'电影'}).click();
    await text(publicPage.locator('[data-count]'),'0 部作品');
    await page.goto(adminOrigin + '/gallery/work/?id=legacy-new');
    await page.getByRole('button',{name:'开始',exact:true}).click();
    await text(page.locator('[data-feedback]'),'已开始');
    assert.equal((await row('SELECT COUNT(*) AS n FROM experiences WHERE work_id=?','legacy-new')).n,1);
    await page.goto(detail);
    await page.getByText('完成日期未知').waitFor();
    await page.getByRole('button',{name:'再次开始',exact:true}).click();
    await page.getByRole('button',{name:'完成',exact:true}).click();
    await text(page.locator('[data-feedback]'),'已完成');
    await page.getByRole('button',{name:'再次开始',exact:true}).click();
    await text(page.locator('[data-feedback]'),'已开始');
    const active = await row("SELECT id FROM experiences WHERE work_id=? AND completed=0",'legacy-a');
    assert.match(active.id,/^[a-f0-9-]{36}$/);
    await page.goto(home);
    const control = page.locator('progress-control').filter({hasText:'合成作品甲'});
    await control.locator('[data-position="3"]').click();
    await text(control.locator('[data-status]'),'已记录');
    assert.equal((await row('SELECT progress FROM progress_records WHERE experience_id=?',active.id)).progress,3);
    await control.locator('[data-undo]').click();
    await text(control.locator('[data-status]'),'已撤销');
    assert.equal(await row('SELECT id FROM progress_records WHERE experience_id=?',active.id),null);
    await page.getByRole('button',{name:'上移合成作品甲'}).click();
    await page.waitForFunction(() => document.querySelector('[data-home-works] h2')?.textContent.includes('合成作品甲'));
    await page.goto(detail);
    await page.getByRole('button',{name:'移出首页'}).click();
    await page.getByRole('button',{name:'加入首页'}).click();
    await text(page.locator('[data-feedback]'),'已加入首页');
    await page.getByRole('button',{name:'记录进度'}).click();
    await page.getByLabel('当前位置（章）').fill('4.5');
    await page.getByRole('button',{name:'记录',exact:true}).click();
    await text(page.locator('[data-feedback]'),'已记录进度');
    await page.goto(adminOrigin+'/gallery/library/');
    await page.getByText('仅收录的合成作品').waitFor();

    await page.goto(adminOrigin+'/gallery/collections/');
    await page.getByRole('button',{name:'新增清单'}).click();
    await page.getByLabel('名称',{exact:true}).fill('合成私人清单');
    await page.getByLabel('正文（Markdown）').fill('**{{work:legacy-a}}** 与 \\{{work:legacy-a}}\n\n`{{work:missing}}`\n\n<script>window.markdownExecuted=true</script>');
    await page.getByRole('button',{name:'保存清单'}).click();
    await page.getByRole('heading',{name:'合成私人清单'}).waitFor();
    assert.equal(await page.locator('[data-collection-content] [data-work-id]').count(),1);
    assert.equal(await page.locator('[data-collection-content] script').count(),0);
    assert.equal(await page.evaluate(() => window.markdownExecuted),undefined);
    await page.getByRole('button',{name:'编辑清单'}).click();
    await page.getByLabel('名称',{exact:true}).fill('改后的合成私人清单');
    await page.getByRole('button',{name:'保存清单'}).click();
    await page.getByRole('heading',{name:'改后的合成私人清单'}).waitFor();
    await page.getByRole('button',{name:'归档清单'}).click();
    await page.getByRole('button',{name:'恢复清单'}).click();
    await text(page.locator('[data-collection-status]'),'已恢复清单');
  });

  await t.test('维护实际差异、冲突、过期及备份与写入故障', async () => {
    const initial = await backup();
    const normal = plan(initial,'正常修改后');
    normal.works.update[0].progressScale = { unit:'节',total:25 };
    await preview(normal,{file:true});
    await text(page.locator('[data-difference]'),'正常修改后');
    await text(page.locator('[data-difference]'),'4.5 章 → 4.5 节');
    assert.equal(await readTitle(),'合成作品甲');
    await confirm(); await outcome('修改已完成');
    assert.equal(await page.locator('[data-receipts] a').count(),2);
    assert.equal(await readTitle(),'正常修改后');

    await preview(plan(initial,'冲突候选'));
    await outcome('存在冲突');
    await text(page.locator('[data-result-message]'),'works/legacy-a.title');

    await preview(plan(github.head,'过期候选'));
    await page.locator('[data-confirm]').waitFor();
    await db.prepare('UPDATE works SET creator=? WHERE id=?').bind('并发修订','legacy-a').run();
    await confirm(); await outcome('审核已过期');
    assert.equal(await readTitle(),'正常修改后');

    await preview(plan(github.head,'前备份失败候选'));
    await page.locator('[data-confirm]').waitFor();
    github.failAt = github.attempts + 1;
    await confirm(); await outcome('执行前备份失败');
    assert.equal(await readTitle(),'正常修改后');

    await preview(plan(github.head,'响应中断后实际标题','模拟传输中断'));
    await confirm(); await outcome('执行结果未知');
    assert.equal(await readTitle(),'响应中断后实际标题');
    assert.equal(await page.locator('[data-retry]').isVisible(),false);

    await db.prepare("CREATE TRIGGER local_verify_drift AFTER UPDATE ON works WHEN NEW.id='legacy-a' AND NEW.title='核验异常' BEGIN UPDATE works SET title='写后额外变更' WHERE id='legacy-private'; END").run();
    await preview(plan(github.head,'核验异常'));
    await confirm(); await outcome('修改已提交，写后验证失败');
    assert.equal(await readTitle(),'核验异常');
    assert.equal(await page.locator('[data-retry]').isVisible(),false);

    const base = await backup();
    await preview(plan(base,'后备份失败后的标题'));
    await page.locator('[data-confirm]').waitFor();
    github.failAt = github.attempts + 1;
    await confirm(); await outcome('修改已完成，后备份失败');
    assert.equal(await readTitle(),'后备份失败后的标题');
    const revision = (await row('SELECT revision FROM gallery_revision WHERE singleton=?',1)).revision;
    await page.locator('[data-retry]').click();
    await outcome('修改已完成');
    assert.equal((await row('SELECT revision FROM gallery_revision WHERE singleton=?',1)).revision,revision);
    assert.equal(await page.locator('[data-receipts] a').count(),2);
  });
  await t.test('管理详情保留 Gallery 的历史日期回退顺序', async () => {
    await db.prepare("INSERT INTO experiences (id,work_id,started_at,completed,completed_at) VALUES ('older-known','legacy-a',?,1,?)")
      .bind('2022-01-01T04:00:00.000Z','2022-02-01T04:00:00.000Z').run();
    await db.prepare("INSERT INTO progress_records (id,experience_id,occurred_at,progress) VALUES ('historical-order','legacy-history',?,1)")
      .bind('2024-01-01T04:00:00.000Z').run();
    await page.goto(detail);
    await page.getByText('开始日期未知 — 完成日期未知').waitFor();
    const periods = await page.locator('[data-period]').allTextContents();
    assert.ok(periods.findIndex(value => value.includes('开始日期未知')) < periods.findIndex(value => value.includes('2022-01-01')));
  });
  assert.deepEqual(errors,[]);
});
