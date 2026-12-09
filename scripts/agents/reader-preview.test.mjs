import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('dist/preview');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');if(!u.pathname.startsWith('/website/'))throw Error('path');let p=resolve(root,decodeURIComponent(u.pathname.slice('/website/'.length)));if(!p.startsWith(root+'/'))throw Error('path');if(u.pathname.endsWith('/'))p+='/index.html';res.setHeader('Content-Type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p))}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.stack || error.message));
  const base = 'http://127.0.0.1:' + server.address().port + '/website/';
  const repo = 'annouimo-web/website';
  const first = '1'.repeat(40), second = '2'.repeat(40);
  const files = {
    readme: '# Fixed snapshot\n\n[Script](src/main.js) · [Unsafe](javascript:alert%281%29)\n\n![Diagram](assets/diagram.svg)\n\n$x^2$\n\n<script>window.fixtureScriptExecuted = true</script>',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><script>window.fixtureSvgExecuted=true</script><rect width="80" height="20" fill="green"/></svg>',
    old: 'const version = "old content";\n',
    new: 'const version = "new content";\n',
    other: '<h1>Text only</h1><script>window.fixtureHtmlExecuted=true</script>',
  };
  const project = { full_name: repo, default_branch: 'main', private: false, visibility: 'public', archived: false };
  const entry = (path, sha, type = 'blob') => ({
    path, type, sha, mode: type === 'blob' ? '100644' : '040000',
    size: type === 'blob' ? Buffer.byteLength(files[sha]) : undefined,
  });
  let liveTip = first, revoked = false, unavailable = false;
  const requests = [];
  const appUrl = process.env.READER_PREVIEW_URL || base + 'reader/';

  if (process.env.READER_LIVE === '1') {
    // No routing or fixtures. Record the request cost and the API-reported quota.
    const quota = [];
    page.on('response', async response => {
      if (response.url().startsWith('https://api.github.com/')) {
        const headers = await response.allHeaders();
        quota.push([new URL(response.url()).pathname, response.status(), headers['x-ratelimit-limit'], headers['x-ratelimit-remaining']]);
      }
    });
    await page.goto(appUrl);
    await page.locator('[data-node="annouimo-web/website/README.md"]').first().click({ timeout: 25_000 });
    await page.locator('[data-file] .prose h1').waitFor();
    assert.equal(await page.locator('[data-file] .prose h1').first().textContent(), 'Website');
    const status = await page.locator('[data-status]').textContent();
    assert.match(status, /annouimo-web\/website · dev · [a-f0-9]{7}/);
    const link = await page.locator('[data-github]').getAttribute('href');
    assert.match(link, /\/blob\/[a-f0-9]{40}\/README.md$/);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-navigation]').waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: '关闭文件' }).click();
    await page.locator('[data-navigation]').waitFor();
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ status, link, requests: quota.length, quota }, null, 2));
  } else {
    await page.route('https://api.github.com/**', async route => {
      const { pathname } = new URL(route.request().url());
      requests.push(pathname);
      const prefix = '/repos/' + repo;
      const paths = {
        '/users/annouimo-web/repos': [project],
        '/users/octocat/repos': [],
        [prefix]: project,
        [prefix + '/branches']: [{ name: 'dev', commit: { sha: first } }, { name: 'main', commit: { sha: second } }],
        [prefix + '/branches/dev']: { name: 'dev', commit: { sha: liveTip } },
        [prefix + '/commits/' + first]: { sha: first, commit: { tree: { sha: 'one' } } },
        [prefix + '/commits/' + second]: { sha: second, commit: { tree: { sha: 'two' } } },
        [prefix + '/commits']: [{ sha: second, commit: { message: 'Second revision' } }, { sha: first, commit: { message: 'First revision' } }],
        [prefix + '/git/trees/one']: { tree: [entry('README.md', 'readme'), entry('assets', 'assets', 'tree'), entry('assets/diagram.svg', 'svg'), entry('src', 'src', 'tree'), entry('src/main.js', 'old'), entry('snippet.html', 'other'), entry('notes', 'notes', 'tree'), entry('notes/agents', 'agents', 'tree'), entry('notes/agents/task.md', 'readme'), entry('data.csv', 'old'), entry('settings.toml', 'old'), entry('package-lock.json', 'old'), entry('.gitignore', 'old')] },
        [prefix + '/git/trees/two']: { tree: [entry('README.md', 'readme'), entry('assets', 'assets', 'tree'), entry('assets/diagram.svg', 'svg'), entry('src', 'src2', 'tree'), entry('src/main.js', 'new'), entry('snippet.html', 'other'), entry('notes', 'notes', 'tree'), entry('notes/agents', 'agents', 'tree'), entry('notes/agents/task.md', 'readme'), entry('data.csv', 'old'), entry('settings.toml', 'old'), entry('package-lock.json', 'old'), entry('.gitignore', 'old')] },
      };
      const blob = pathname.startsWith(prefix + '/git/blobs/') ? files[pathname.split('/').at(-1)] : undefined;
      const data = blob ? { encoding: 'base64', content: Buffer.from(blob).toString('base64') } : paths[pathname];
      if (pathname === prefix && (unavailable || revoked)) {
        await route.fulfill({ status: revoked ? 404 : 429, json: {} });
      } else {
        await route.fulfill({ status: data ? 200 : 404, json: data ?? {} });
      }
    });

    const click = id => page.locator('[data-node=' + JSON.stringify(id) + ']:visible').first().click();
    const button = name => page.getByRole('button', { name, exact: true });
    const waitText = (selector, text) => page.waitForFunction(([selector, text]) =>
      document.querySelector(selector)?.textContent?.includes(text), [selector, text]);

    await page.goto(appUrl);
    // File types and compressed agents directories use distinct, local SVGs.
    const icon = path => page.locator('[data-node=' + JSON.stringify(repo + '/' + path) + ']:visible').first();
    await icon('README.md').waitFor();
    for (const [path, kind] of [
      ['README.md', 'markdown'], ['notes/agents', 'agents'], ['assets', 'dir'],
      ['snippet.html', 'web'], ['data.csv', 'table'], ['settings.toml', 'data'],
      ['package-lock.json', 'lock'], ['.gitignore', 'git'],
    ]) {
      assert.equal(await icon(path).getAttribute('data-icon-kind'), kind);
      assert.equal(await icon(path).locator('[data-icon] svg').count(), 1);
    }
    await click(repo + '/src');
    assert.equal(await icon('src/main.js').getAttribute('data-icon-kind'), 'javascript');
    await click(repo + '/README.md');
    await waitText('[data-file] h1', 'Fixed snapshot');
    await page.waitForFunction(() => document.querySelector('[data-file] img')?.naturalWidth === 80);
    assert.match(await page.locator('[data-file] img').getAttribute('src'), /^blob:/);
    assert.equal(await page.locator('[data-file] .katex').count(), 1);
    assert.equal(await page.locator('[data-file] script,[data-file] svg').count(), 0);
    await page.getByRole('link', { name: 'Script' }).click();
    await waitText('[data-file] pre', 'old content');
    await button('全屏').click();
    await page.locator('[data-navigation]').waitFor({ state: 'hidden' });
    await button('退出全屏').click();
    await button('版本').click();
    await button('将当前提交设为比较基准').click();
    await page.locator('[data-panel-close]').click();

    liveTip = second;
    await button('检查分支更新').click();
    await button('切换到 2222222').waitFor();
    assert.match(await page.locator('[data-file] pre').textContent(), /old content/);
    await button('切换到 2222222').click();
    await waitText('[data-file] pre', 'new content');
    await button('版本').click();
    await button('查看净变化').click();
    await button('修改 · src/main.js').click();
    await waitText('[data-file] .is-added', 'new content');
    await waitText('[data-file] .is-removed', 'old content');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-navigation]').waitFor({ state: 'hidden' });
    await button('路径搜索').click();
    await page.getByLabel('文件名或路径').fill('snippet');
    await button('snippet.html').click();
    await waitText('[data-file] pre', '<script>');
    assert.equal(await page.locator('[data-file] script').count(), 0);
    assert.equal(await page.evaluate(() => window.fixtureScriptExecuted || window.fixtureSvgExecuted || window.fixtureHtmlExecuted), undefined);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

    await button('版本').click();
    await button('加载提交历史').click();
    await button('1111111 · First revision').click();
    await waitText('[data-status]', '1111111');
    await page.reload();
    await waitText('[data-file] pre', '<script>');
    assert.equal(requests.filter(path => path.endsWith('/git/blobs/other')).length, 1, 'IndexedDB reused blob after reload');
    unavailable = true;
    await button('检查分支更新').click();
    await waitText('[data-notice]', 'request limit');
    await waitText('[data-file] pre', '<script>');
    unavailable = false;
    await button('设置').click();
    await button('清除全部缓存').click();
    await waitText('[data-panel-body]', '0 KiB');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('annouimo.reader.preferences.v1')).baselines['annouimo-web/website:dev']), first);
    await page.locator('[data-panel-close]').click();
    revoked = true;
    await button('检查分支更新').click();
    await page.locator('[data-reading]').waitFor({ state: 'hidden' });
    await waitText('[data-notice]', '404');
    await button('设置').click();
    await page.getByLabel('关注所有者').fill('octocat');
    await button('关注').click();
    await waitText('[data-status]', 'octocat');

    assert.deepEqual(errors, []);
    // Preview route reuses Reader components and must not use the GitHub API.
    const requestCount = requests.length;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base + 'reader/git-preview/');
    const git = page.locator('[data-git-panel]');
    await git.waitFor();
    // The SVG rail and text occupy distinct grid tracks, with matching row centers.
    const verifyGraph = async () => {
      const layout = await git.locator('.git-graph').evaluate(graph => {
        const rail = graph.querySelector('svg').getBoundingClientRect();
        const rows = [...graph.querySelectorAll('.git-commit')];
        const nodes = [...graph.querySelectorAll('svg circle')].filter(c => c.getAttribute('r') !== '8');
        return rows.map((row,i) => {
          const rect=row.getBoundingClientRect(), title=row.querySelector('.git-commit-title').getBoundingClientRect();
          const node=nodes[i].getBoundingClientRect();
          return {separate:title.left>=rail.right && rect.left>=rail.right-1, aligned:Math.abs(rect.top+rect.height/2-node.top-node.height/2)<1.5,height:rect.height};
        });
      });
      assert.equal(layout.length,8);
      assert.ok(layout.every(row=>row.separate && row.aligned && row.height===44),JSON.stringify(layout));
    };
    await git.locator('[data-commit="d400001"]').waitFor();
    await verifyGraph();
    await git.locator('[data-commit="d400001"]').click();
    assert.equal(await git.locator('[data-commit="d400001"]').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(errors, []);
    assert.match(await page.locator('[data-status]').textContent(), /d900001/);
    await git.getByRole('button', {name:'阅读此版本', exact:true}).click();
    assert.match(await page.locator('[data-status]').textContent(), /d400001/);
    await git.locator('[data-commit="d900001"]').click();
    assert.equal(await git.locator('[data-commit="d900001"]').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(errors, []);
    await git.getByRole('button', {name:'阅读此版本', exact:true}).click();
    await git.getByRole('button', {name:'比较基准与当前', exact:true}).click();
    await git.getByRole('button', {name:'关闭 Git 面板'}).click();
    await page.locator('[data-demo-exit]').waitFor();
    await page.locator('[data-file] .reader-diff').waitFor();
    // Closing the side panel changes the available width; let ResizeObserver
    // finish the responsive layout before checking node geometry and colors.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const node = path=>page.locator('[data-node="demo/reader/'+path+'"]:visible').first();
    const src=node('src');
    assert.equal(await src.locator('.reader-change-counts').textContent(),'+1~2−1');
    for(const [path,kind] of [['src/index.ts','M'],['src/cache.ts','M'],['src/diagnostics.ts','A'],['src/legacy.ts','D']]){
      assert.equal(await node(path).getAttribute('data-change'),kind);
    }
    const verifyColors = async expected => {
      // Query the current document in one synchronous browser task. Element handles
      // obtained before a responsive redraw may refer to detached template clones.
      const readStyles = () => {
        const getNode = path => [...document.querySelectorAll('[data-node="demo/reader/'+path+'"]')]
          .find(el=>el.isConnected && el.getClientRects().length && getComputedStyle(el).visibility==='visible');
        const paths=['src/index.ts','src/diagnostics.ts','src/legacy.ts'];
        const colors=paths.map(path=>{
          const el=getNode(path);
          return el ? ['[data-name]','[data-icon]','.reader-change-mark'].map(selector=>{
            const child=el.querySelector(selector);
            return child?.isConnected ? getComputedStyle(child).color : null;
          }) : null;
        });
        const dir=getNode('src');
        const counts=dir ? [...dir.querySelectorAll('.reader-change-counts > span')].map(el=>getComputedStyle(el).color) : [];
        return {colors,counts,scheme:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'};
      };
      const actual=await page.evaluate(readStyles);
      assert.deepEqual(actual.colors,expected.map(color=>Array(3).fill(color)),JSON.stringify(actual));
      assert.deepEqual(actual.counts,[expected[1],expected[0],expected[2]],JSON.stringify(actual));
    };
    await page.emulateMedia({colorScheme:'light'});
    await verifyColors(['rgb(139, 92, 18)','rgb(34, 110, 62)','rgb(163, 44, 44)']);
    await page.emulateMedia({colorScheme:'dark'});
    await verifyColors(['rgb(237, 191, 114)','rgb(139, 208, 157)','rgb(244, 160, 160)']);
    await page.emulateMedia({colorScheme:'light'});
    assert.equal(await page.evaluate(()=>{
      const el=[...document.querySelectorAll('[data-node="demo/reader/src/legacy.ts"] [data-name]')].find(el=>el.isConnected&&el.getClientRects().length);
      return el ? getComputedStyle(el).textDecorationLine : null;
    }),'line-through');
    assert.equal(await node('docs/agents').locator('.reader-change-counts').textContent(),'~1');
    assert.equal(await git.locator('[data-git-summary]').textContent(),'+1~4−1');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', {name:'Git', exact:true}).click();
    await git.waitFor();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await verifyGraph();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await git.getByRole('button', {name:'关闭 Git 面板'}).click();
    assert.equal(requests.length, requestCount);
    assert.deepEqual(errors, []);
    console.log('Reader fixed snapshots, history, comparison, cache, safe rendering and narrow layout verified');
  }
} finally {
  await browser?.close();
  server.close();
}
