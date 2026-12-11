import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
import { classify } from '../../src/public/sections/software/reader/navigation/classification.ts';
import { githubReaderLink, githubReadingTarget, resolveGithubReadingTarget } from '../../src/public/sections/software/reader/workspace/links.ts';
import { layoutGraph } from '../../src/public/sections/software/reader/git/graph-layout.ts';

// 默认分类面向人的阅读，不隐藏配置、构建文件或外围目录。
for(const name of ['semantic.toml','package.json','pyproject.toml','Cargo.toml','go.mod','pom.xml','Makefile','CMakeLists.txt','Justfile','uv.lock','go.sum','astro.config.mjs','wrangler.admin.jsonc','LICENSE','.nojekyll'])assert.equal(classify(name).compact,true,name);
for(const name of ['agents','archive','records','assets','.github','fixtures','notes','vendor','target'])assert.equal(classify(name,true).compact,true,name);
for(const name of ['src','tests','docs','scripts','target-pic'])assert.equal(classify(name,true).compact,false,name);
assert.equal(classify('README.md').icon,'readme');
assert.equal(classify('AGENTS.md').icon,'agreement');
assert.ok(classify('main.py').priority<classify('index.ts').priority);
assert.equal(classify('index.ts').icon,'module');

// Loaded ancestry, rather than timestamps or branch names, determines the order and lanes.
{
  const item=(sha,parents,date)=>({sha,parents,date,message:sha});
  const inputs=[item('root',[],'2026-12-09T10:00:00Z'),item('left',['root'],'2026-12-09T08:00:00Z'),
    item('right',['root'],'2026-12-09T09:00:00Z'),item('merge',['left','right','unloaded'],'2026-12-09T07:00:00Z')];
  const layout=layoutGraph([...inputs,inputs[1]]);
  assert.equal(layout.rows.length,4);
  assert.equal(layout.rows[0].commit.sha,'merge');
  assert.equal(layout.rows.at(-1).commit.sha,'root');
  assert.equal(layout.rows[0].edges.filter(edge=>edge.missing).length,1);
  assert.equal(layout.rows[0].edges.find(edge=>edge.missing).parent,'unloaded');
  for(const [i,row] of layout.rows.entries())for(const edge of row.edges.filter(edge=>!edge.missing)){
    const target=layout.rows.findIndex(r=>r.commit.sha===edge.parent);
    assert.ok(target>i);
    assert.equal(layout.rows[target].lane,edge.to);
    assert.equal(layout.rows[target].incoming,true);
    assert.ok(layout.rows.slice(i+1,target).every(r=>r.continuing.includes(edge.to)));
  }
  assert.ok(layout.lanes>=2);
  assert.deepEqual(layoutGraph([]).rows,[]);
}

// 外链解析纯逻辑：最长完整分支名、固定 SHA、原始锚点及不支持的链接。
{
  const root='https://github.com/example/project', branches=[{name:'feature'},{name:'feature/reader'},{name:'main'}];
  assert.deepEqual(resolveGithubReadingTarget(root,branches),{repo:'example/project'});
  const target=resolveGithubReadingTarget(root+'/blob/feature/reader/docs/a.md#heading',branches);
  assert.equal(target.branch,'feature/reader');assert.equal(target.path,'docs/a.md');assert.equal(target.anchor,'heading');
  assert.equal(resolveGithubReadingTarget(root+'/tree/'+'a'.repeat(40)+'/src',branches).commit,'a'.repeat(40));
  assert.equal(resolveGithubReadingTarget(root+'/blob/unknown/README.md',branches),undefined);
  for(const href of [root+'/issues/1',root+'/pull/2',root+'/actions',root+'/releases/tag/v1','https://github.com.example/project','javascript:alert(1)'])assert.equal(githubReadingTarget(href),undefined);
  assert.equal(new URL(githubReaderLink(root,'https://example.test/software/reader/?repo=old/project')).searchParams.get('github'),root);
}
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
  const first = '1'.repeat(40), second = '2'.repeat(40), third = '3'.repeat(40);
  const files = {
    readme: '# Fixed snapshot\n\n[Script](src/main.js) · [GitHub file](https://github.com/annouimo-web/website/blob/main/README.md#fixed-snapshot) · [GitHub issue](https://github.com/annouimo-web/website/issues/1) · [Unsafe](javascript:alert%281%29)\n\n![Diagram](assets/diagram.svg)\n\n$x^2$\n\n```astro\n---\nconst title: string = "Reader";\n---\n<h1>{title}</h1>\n```\n\n<script>window.fixtureScriptExecuted = true</script>',
    astro: '---\n// ## Reader fixture\n//\n// **Readable comment**\nconst title: string = "Reader";\n---\n<h1>{title}</h1>\n',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><script>window.fixtureSvgExecuted=true</script><rect width="80" height="20" fill="green"/></svg>',
    old: 'const version = "old content";\n',
    new: 'const version = "new content";\n',
    other: '<h1>Text only</h1><script>window.fixtureHtmlExecuted=true</script>',
    legacy: 'const legacy = true;\n',
    added: 'const diagnostic = true;\n',
  };
  const project = { full_name: repo, default_branch: 'main', private: false, visibility: 'public', archived: false };
  const entry = (path, sha, type = 'blob') => ({
    path, type, sha, mode: type === 'blob' ? '100644' : '040000',
    size: type === 'blob' ? Buffer.byteLength(files[sha]) : undefined,
  });
  let liveTip = first, revoked = false, unavailable = false;
  const requests = [], historyRequests = [];
  const appUrl = process.env.READER_PREVIEW_URL || base + 'public/software/reader/';
  const linked = (params={}) => {
    const url=new URL(appUrl);
    url.search=new URLSearchParams({repo,...params}).toString();
    return url.href;
  };

  if (process.env.READER_LIVE === '1') {
    // No routing or fixtures. Record the request cost and the API-reported quota.
    const quota = [];
    page.on('response', async response => {
      if (response.url().startsWith('https://api.github.com/')) {
        const headers = await response.allHeaders();
        quota.push([new URL(response.url()).pathname, response.status(), headers['x-ratelimit-limit'], headers['x-ratelimit-remaining']]);
      }
    });
    await page.goto(linked({branch:'dev'}));
    await page.locator('[data-node="annouimo-web/website/README.md"]').first().click({ timeout: 25_000 });
    await page.locator('[data-file] .prose h1').waitFor();
    assert.equal(await page.locator('[data-file] .prose h1').first().textContent(), 'Website');
    const status = await page.evaluate(()=>JSON.parse(localStorage.getItem('annouimo.reader.preferences.v1')).lastReading);
    assert.equal(status.repo, repo);assert.equal(status.branch,'dev');assert.match(status.commit,/^[a-f0-9]{40}$/);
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
      const { pathname, searchParams } = new URL(route.request().url());
      requests.push(pathname);
      const prefix = '/repos/' + repo;
      if(pathname==='/rate_limit'){
        const auth=route.request().headers().authorization;
        if(auth==='Bearer fixture_invalid'){await route.fulfill({status:401,json:{}});return;}
        const limit=auth?5000:60;
        await route.fulfill({status:200,json:{resources:{core:{limit,remaining:limit-1,reset:Math.floor(Date.now()/1000)+3600}}}});return;
      }
      const paths = {
        '/users/annouimo-web/repos': [project,{...project,full_name:'annouimo-web/legacy',archived:true}],
        '/users/octocat/repos': [],
        [prefix]: project,
        [prefix + '/actions/runs']: {workflow_runs:[
          {id:125,workflow_id:2,name:'Website preview',head_branch:'dev',status:'in_progress',conclusion:null,updated_at:'2026-12-10T00:05:00Z'},
          {id:124,workflow_id:2,name:'Website preview',head_branch:'main',status:'completed',conclusion:'success',updated_at:'2026-12-10T00:04:00Z'},
          {id:123,workflow_id:1,name:'Website check',head_branch:'main',status:'completed',conclusion:'success',updated_at:'2026-12-10T00:00:00Z'}
        ]},
        [prefix + '/pages']: {html_url:'https://annouimo-web.github.io/website/',status:'built'},
        [prefix + '/branches']: [{ name: 'dev', commit: { sha: liveTip } }, { name: 'main', commit: { sha: third } }],
        [prefix + '/branches/dev']: { name: 'dev', commit: { sha: liveTip } },
        [prefix + '/commits/' + first]: { sha: first, commit: { tree: { sha: 'one' } } },
        [prefix + '/commits/' + second]: { sha: second, commit: { tree: { sha: 'two' } } },
        [prefix + '/commits/' + third]: { sha: third, commit: { tree: { sha: 'one' } } },
        [prefix + '/git/trees/one']: { tree: [entry('README.md', 'readme'), entry('assets', 'assets', 'tree'), entry('assets/diagram.svg', 'svg'), entry('src', 'src', 'tree'), entry('src/main.js', 'old'), entry('src/legacy.js','legacy'), entry('snippet.html', 'other'), entry('component.astro', 'astro'), entry('notes', 'notes', 'tree'), entry('notes/agents', 'agents', 'tree'), entry('notes/agents/task.md', 'readme'), entry('data.csv', 'old'), entry('settings.toml', 'old'), entry('package-lock.json', 'old'), entry('.gitignore', 'old')] },
        [prefix + '/git/trees/two']: { tree: [entry('README.md', 'readme'), entry('assets', 'assets', 'tree'), entry('assets/diagram.svg', 'svg'), entry('src', 'src2', 'tree'), entry('src/main.js', 'new'), entry('src/diagnostics.js','added'), entry('snippet.html', 'other'), entry('component.astro', 'astro'), entry('notes', 'notes', 'tree'), entry('notes/agents', 'agents', 'tree'), entry('notes/agents/task.md', 'readme'), entry('data.csv', 'old'), entry('settings.toml', 'old'), entry('package-lock.json', 'old'), entry('.gitignore', 'old')] },
      };
      if(pathname===prefix+'/commits'){
        const start=searchParams.get('sha'), pageNumber=Number(searchParams.get('page'));
        historyRequests.push([start,pageNumber]);
        const item=(sha,parents,message,date)=>({sha,parents:parents.map(sha=>({sha})),commit:{message,author:{name:'Fixture'},committer:{date}}});
        const root=item(first,[],'First revision','2026-12-09T07:00:00Z');
        const main=item(third,[first],'Main revision','2026-12-09T08:00:00Z');
        const merge=item(second,[first,third],'Second revision','2026-12-09T09:00:00Z');
        const pageData=start===first?[root]:pageNumber===1?(start===second?[merge,main]:[main]):[root];
        // GitHub exposes pagination headers to cross-origin browser clients.
        const headers={'access-control-allow-origin':'*','access-control-expose-headers':'Link'};
        if(start!==first&&pageNumber===1)headers.link='<https://api.github.com/example?page=2>; rel="next"';
        await route.fulfill({status:200,json:pageData,headers});return;
      }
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

    // 首次打开无请求；直接打开与恢复不依赖关注，错误链接不改变阅读目标。
    const followOwner=async name=>{
      await page.locator('#reader-repository .ann-select-trigger').click();
      await page.locator('#reader-repository [data-value="__open__"]').click();
      await button('关注所有者').click();
      await page.getByRole('textbox',{name:'关注所有者',exact:true}).fill(name);
      await button('关注').click();
      await page.locator('[data-panel]').waitFor({state:'hidden'});
    };
    const preferences=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('annouimo.reader.preferences.v1')??'{}'));
    // 公共列表保持文字主入口与独立图标链接，窄屏不溢出。
    await page.goto(base+'public/software/');
    const catalog = page.getByRole('navigation',{name:'软件入口'});
    assert.equal(await catalog.getByRole('link',{name:'Routilet：下载 Routilet'}).getAttribute('href'),'https://github.com/Routilet/routilet/releases');
    assert.equal(await catalog.getByRole('link',{name:'Reader：打开 Reader 软件',exact:true}).getAttribute('href'),'/website/public/software/reader/');
    assert.match(await catalog.getByRole('link',{name:'Reader：阅读 Reader 源码',exact:true}).getAttribute('href'),/repo=annouimo-web%2Freader$/);
    assert.equal(await catalog.getByRole('link',{name:'Reader：打开 Reader GitHub 仓库',exact:true}).getAttribute('href'),'https://github.com/annouimo-web/reader');
    assert.match(await catalog.getByRole('link',{name:'Routilet：阅读 Routilet 源码',exact:true}).getAttribute('href'),/repo=Routilet%2Froutilet$/);
    assert.equal(await catalog.getByRole('link',{name:'Routilet：打开 Routilet GitHub 仓库',exact:true}).getAttribute('href'),'https://github.com/Routilet/routilet');
    assert.equal(await catalog.getByText('Annouimo Web',{exact:true}).count(),0);
    assert.equal(await catalog.locator('a a').count(),0);
    await page.setViewportSize({width:320,height:800});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.setViewportSize({width:1440,height:900});
    await page.goto(base+'public/research/');
    assert.match(await page.getByRole('link',{name:'电推进研究：阅读研究仓库'}).getAttribute('href'),/repo=Annouimo%2Felectric-propulsion-lab$/);
    assert.equal(requests.length,0);
    await page.goto(appUrl);
    await page.locator('[data-empty]').waitFor({state:'visible'});
    assert.equal(await page.locator('[data-breadcrumb]').count(),0);
    assert.deepEqual(errors, [], 'Reader must initialize without the removed breadcrumb');
    assert.equal(requests.length,0);
    await page.locator('#reader-repository .ann-select-trigger').click();
    await page.locator('#reader-repository [data-value="__open__"]').click();
    await page.getByRole('textbox',{name:'仓库',exact:true}).waitFor();
    await page.locator('[data-panel-close]').click();
    assert.deepEqual((await preferences()).owners??[],[]);
    await page.goto(appUrl+'?branch=dev');
    await waitText('[data-notice]','请输入 GitHub 仓库');
    assert.equal(requests.length,0);
    await page.goto(appUrl+'?owner=annouimo-web&repo='+repo);
    await waitText('[data-notice]','不能同时指定');
    assert.equal(requests.length,0);
    await page.goto(appUrl+'?owner=Annouimo-Web');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('annouimo.reader.preferences.v1')??'{}').lastReading?.commit==='3'.repeat(40));
    assert.deepEqual((await preferences()).owners,[]);
    await page.goto(appUrl+'?branch=dev');
    await waitText('[data-notice]','请输入 GitHub 仓库');
    await page.locator('[data-empty-open]').click();
    await page.getByRole('textbox',{name:'仓库',exact:true}).fill('https://github.com/'+repo);
    await button('打开').click();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('annouimo.reader.preferences.v1')??'{}').lastReading?.commit==='3'.repeat(40));
    assert.deepEqual((await preferences()).owners,[]);
    await button('更多操作').click();
    await button('设置').click();
    const archived=page.getByRole('checkbox',{name:'显示已归档仓库'});
    await archived.waitFor();
    assert.equal(await archived.evaluate(el=>getComputedStyle(el).borderRadius),'4px');
    assert.equal(await archived.evaluate(el=>el.classList.contains('ann-switch-input')),false);
    assert.equal(await button('隐藏 legacy').count(),0);
    await archived.check();await button('隐藏 legacy').waitFor();
    const columns=()=>page.locator('[data-repo-list]').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(await columns(),2);
    await page.setViewportSize({width:390,height:844});assert.equal(await columns(),1);
    await page.setViewportSize({width:1440,height:900});
    await archived.uncheck();await button('隐藏 legacy').waitFor({state:'detached'});
    assert.equal(await page.getByRole('textbox',{name:'关注所有者',exact:true}).count(),0);
    await page.locator('[data-panel-close]').click();
    await followOwner('https://github.com/annouimo-web');
    assert.equal((await preferences()).lastReading.commit,third);
    await button('更多操作').click();await button('设置').click();
    await button('取消关注 annouimo-web').waitFor();
    assert.equal((await preferences()).lastReading.commit,third);
    await button('取消关注 annouimo-web').click();
    await button('取消关注 annouimo-web').waitFor({state:'detached'});
    assert.deepEqual((await preferences()).owners,[]);
    assert.equal((await preferences()).lastReading.commit,third);
    await button('隐藏 website').click();
    await page.locator('[data-panel-close]').click();
    assert.deepEqual((await preferences()).hidden,[repo]);
    assert.equal(await page.locator('#reader-repository [data-selected]').textContent(),repo);
    await page.goto(linked({branch:'does-not-exist'}));
    await waitText('[data-notice]','找不到指定分支');
    assert.equal((await preferences()).lastReading.commit,third);
    await page.goto(linked({branch:'dev',commit:'4'.repeat(40)}));
    await waitText('[data-notice]','404');
    assert.equal((await preferences()).lastReading.commit,third);
    await page.goto(linked({branch:'dev',commit:first,path:'src/missing.js'}));
    await waitText('[data-notice]','找不到指定路径');
    assert.equal((await preferences()).lastReading.path,'');
    await page.goto(linked({branch:'dev',commit:first,path:'README.md'}));
    await waitText('[data-file] h1','Fixed snapshot');
    assert.equal((await preferences()).lastReading.path,'README.md');
    const external=page.getByRole('link',{name:'GitHub file',exact:true});
    const externalHref=await external.getAttribute('href');
    assert.equal(new URL(externalHref).searchParams.get('github'),'https://github.com/annouimo-web/website/blob/main/README.md#fixed-snapshot');
    assert.equal(await external.getAttribute('target'),'_blank');
    assert.equal(await page.getByRole('link',{name:'GitHub issue',exact:true}).getAttribute('href'),'https://github.com/annouimo-web/website/issues/1');
    const beforeStatus=(await preferences()).lastReading;
    assert.equal(requests.filter(p=>p.endsWith('/actions/runs')||p.endsWith('/pages')).length,0);
    const statusIcon=await button('工程状态').evaluate(el=>({html:el.innerHTML,title:el.title,color:getComputedStyle(el).color}));
    assert.equal(await button('工程状态').getAttribute('data-state'),null);
    await button('更多操作').click();
    assert.equal(await page.locator('[data-more-actions] [data-repository-status]').count(),0);
    assert.equal(await page.locator('[data-more-actions]').getByText('刷新分支列表').count(),0);
    await button('更多操作').click();
    await button('工程状态').click();
    await waitText('[data-panel-body]','Website check');
    await waitText('[data-panel-body]','annouimo-web.github.io/website/');
    assert.equal(await page.locator('.reader-status-workflow').count(),2);
    assert.equal(await page.locator('.reader-status-latest').count(),2);
    const history=page.locator('.reader-status-workflow details');
    assert.equal(await history.locator('summary').count(),1);
    assert.equal(await history.locator('.reader-status-history').isVisible(),false);
    await history.locator('summary').click();
    assert.equal(await history.locator('.reader-status-history').isVisible(),true);
    assert.equal(await page.getByRole('link',{name:'Website check · main · 成功 · 运行详情',exact:true}).getAttribute('href'),'https://github.com/annouimo-web/website/actions/runs/123');
    assert.equal(await page.getByRole('link',{name:'打开网站 ↗',exact:true}).getAttribute('href'),'https://annouimo-web.github.io/website/');
    assert.equal(await button('工程状态').getAttribute('data-state'),null);
    assert.deepEqual(await button('工程状态').evaluate(el=>({html:el.innerHTML,title:el.title,color:getComputedStyle(el).color})),statusIcon);
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.locator('[data-panel]').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await page.setViewportSize({width:1440,height:900});
    assert.deepEqual((await preferences()).lastReading,beforeStatus);
    await page.locator('[data-panel-close]').click();
    await page.goto(externalHref);
    await waitText('[data-file] h1','Fixed snapshot');
    assert.equal((await preferences()).lastReading.commit,third);
    await page.goto(linked({branch:'dev',commit:first,path:'README.md'}));
    await waitText('[data-file] h1','Fixed snapshot');
    await page.goto(appUrl);
    await waitText('[data-file] h1','Fixed snapshot');
    assert.deepEqual((await preferences()).owners,[]);
    assert.equal((await preferences()).lastReading.commit,first);
    // 原有回归场景从未关注仓库的恢复位置继续。
    // File types and compressed agents directories use distinct, local SVGs.
    const icon = path => page.locator('[data-node=' + JSON.stringify(repo + '/' + path) + ']:visible').first();
    await icon('README.md').waitFor();
    for (const [path, kind] of [
      ['README.md', 'readme'], ['notes', 'dir'], ['assets', 'dir'],
      ['snippet.html', 'web'], ['data.csv', 'table'], ['settings.toml', 'data'],
      ['package-lock.json', 'lock'], ['.gitignore', 'git'],
    ]) {
      assert.equal(await icon(path).getAttribute('data-icon-kind'), kind);
      assert.equal(await icon(path).locator('[data-icon] svg').count(), 1);
    }
    assert.equal(await icon('notes').evaluate(el=>!!el.closest('.reader-aux')),true);
    await click(repo+'/notes');
    assert.equal(await icon('notes').evaluate(el=>!!el.closest('.reader-aux')),false);
    assert.equal(await icon('notes/agents').getAttribute('data-icon-kind'),'agents');
    await click(repo + '/src');
    assert.equal(await icon('notes').evaluate(el=>!!el.closest('.reader-aux')),true);
    assert.equal(await icon('src/main.js').getAttribute('data-icon-kind'), 'entry');
    await click(repo + '/README.md');
    await waitText('[data-file] h1', 'Fixed snapshot');
    await page.waitForFunction(() => document.querySelector('[data-file] img')?.naturalWidth === 80);
    assert.match(await page.locator('[data-file] img').getAttribute('src'), /^blob:/);
    assert.equal(await page.locator('[data-file] .katex').count(), 1);
    assert.equal(await page.locator('[data-file] script,[data-file] svg').count(), 0);
    // Astro 围栏和独立文件都应高亮前置脚本，并在同一 DOM 中切换明暗颜色。
    const verifyAstro = async () => {
      const pre = page.locator('[data-file] pre.shiki:visible').first();
      await pre.waitFor({ timeout: 30_000 });
      const keyword = pre.locator('span[style]').filter({ hasText: /^\s*const\s*$/ }).first();
      await keyword.waitFor();
      await page.emulateMedia({ colorScheme: 'light' });
      const light = await keyword.evaluate(el => getComputedStyle(el).color);
      await page.emulateMedia({ colorScheme: 'dark' });
      const dark = await keyword.evaluate(el => getComputedStyle(el).color);
      assert.notEqual(light, dark);
      assert.match(await pre.textContent(), /const title: string/);
      assert.equal(await pre.locator('h1').count(), 0);
      await page.emulateMedia({ colorScheme: 'light' });
    };
    await verifyAstro();
    await click(repo + '/component.astro');
    await verifyAstro();
    const source = page.locator('[data-file] pre.reader-code');
    assert.match(await source.textContent(), /\/\/ ## Reader fixture/);
    assert.match(await source.textContent(), /\/\/ \*\*Readable comment\*\*/);
    assert.equal(await page.locator('[data-review-mode]').count(), 0);
    await click(repo + '/README.md');
    await page.getByRole('link', { name: 'Script' }).click();
    await waitText('[data-file] pre', 'old content');
    await button('全屏').click();
    await page.locator('[data-navigation]').waitFor({ state: 'hidden' });
    await button('退出全屏').click();
    const liveGit=page.locator('[data-git-panel]');
    const openGit=()=>button('版本历史').click();
    const closeGit=()=>button('关闭版本历史').click();
    const commitRow=sha=>liveGit.locator('[data-commit="'+sha+'"]');
    const waitVersion=commit=>page.waitForFunction(sha=>JSON.parse(localStorage.getItem('annouimo.reader.preferences.v1')??'{}').lastReading?.commit===sha,commit);
    await openGit();
    await commitRow(first).waitFor();
    await commitRow(third).waitFor();
    await liveGit.locator('svg [data-from="'+third+'"][data-parent="'+first+'"]').waitFor({state:'attached'});
    assert.equal(await liveGit.locator('.git-commit').count(),2);
    assert.deepEqual(historyRequests,[[first,1],[third,1]]);
    await button('加载更多提交').click();
    await liveGit.locator('[data-git-more]').waitFor({state:'hidden'});
    await commitRow(third).click();
    await liveGit.waitFor({state:'hidden'});
    await waitVersion(third);
    await page.locator('#git-branch .ann-select-trigger').click();
    await page.locator('#git-branch [data-value="main"]').click();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('annouimo.reader.preferences.v1')).lastReading.branch==='main');
    assert.equal((await preferences()).lastReading.commit,third);
    await page.locator('#git-branch .ann-select-trigger').click();
    await page.locator('#git-branch [data-value="dev"]').click();
    await button('阅读最新版').click();
    await waitVersion(first);
    await button('标记已读').click();
    await page.waitForFunction(sha=>JSON.parse(localStorage.getItem('annouimo.reader.preferences.v1')).baselines['annouimo-web/website:dev']===sha,first);
    liveTip=second;
    await button('获取更新').click();
    await button('阅读最新版').waitFor();
    assert.match(await page.locator('[data-file] pre').textContent(), /old content/);
    await button('阅读最新版').click();
    await waitVersion(second);
    await waitText('[data-file] .is-added','new content');
    await openGit();
    await commitRow(second).waitFor();
    for(const parent of [first,third])await liveGit.locator('svg [data-from="'+second+'"][data-parent="'+parent+'"]').waitFor({state:'attached'});
    await closeGit();
    await waitText('[data-file] .is-removed','old content');
    await page.locator('[data-file] pre.reader-diff.shiki').waitFor({ timeout: 30_000 });
    assert.ok(await page.locator('[data-file] .reader-code-line.is-added span[style]').count());
    const addedLine = page.locator('[data-file] .reader-code-line.is-added').first();
    await page.emulateMedia({ colorScheme: 'dark' });
    assert.equal(await addedLine.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(41, 59, 46)');
    await page.emulateMedia({ colorScheme: 'light' });
    const changedNode=path=>page.locator('[data-node='+JSON.stringify(repo+'/'+path)+']:visible').first();
    assert.equal(await changedNode('src').locator('.reader-change-counts').count(),0);
    assert.equal(await changedNode('src/main.js').getAttribute('data-change'),'M');
    assert.equal(await changedNode('src/diagnostics.js').getAttribute('data-change'),'A');
    assert.equal(await changedNode('src/legacy.js').getAttribute('data-change'),'D');
    await click(repo+'/src/legacy.js');
    await waitText('[data-file] .is-removed','const legacy');
    assert.ok((await page.locator('[data-github]').getAttribute('href')).endsWith('/blob/'+first+'/src/legacy.js'));
    await page.context().grantPermissions(['clipboard-read','clipboard-write']);
    await button('更多操作').click();
    await button('复制阅读链接').click();
    await waitText('[data-notice]','已复制阅读链接');
    const share=new URL(await page.evaluate(()=>navigator.clipboard.readText()));
    assert.equal(share.searchParams.get('repo'),repo);
    assert.equal(share.searchParams.get('commit'),first);
    assert.equal(share.searchParams.get('path'),'src/legacy.js');
    assert.equal(new URL(page.url()).search,'');
    await click(repo+'/src/main.js');
    await waitText('[data-file] .is-added','new content');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-navigation]').waitFor({ state: 'hidden' });
    await page.getByRole('button',{name:'关闭文件'}).click();
    await button('‹ 上一级').click();
    await click(repo+'/snippet.html');
    await waitText('[data-file] pre', '<script>');
    assert.equal(await page.locator('[data-file] script').count(), 0);
    assert.equal(await page.evaluate(() => window.fixtureScriptExecuted || window.fixtureSvgExecuted || window.fixtureHtmlExecuted), undefined);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

    await openGit();
    await commitRow(first).click();
    await waitVersion(first);
    await liveGit.waitFor({state:'hidden'});
    await page.reload();
    await waitText('[data-file] pre', '<script>');
    assert.equal(requests.filter(path => path.endsWith('/git/blobs/other')).length, 1, 'IndexedDB reused blob after reload');
    unavailable = true;
    // The tracked tip is newer; refresh the branch list without leaving the fixed snapshot.
    await page.locator('#git-branch .ann-select-trigger').click();
    await page.locator('#git-branch [data-value=":refresh"]').click();
    await waitText('[data-notice]', 'GitHub 请求已达限额');
    await waitText('[data-file] pre', '<script>');
    unavailable = false;
    await page.reload();await waitText('[data-file] pre','<script>');
    await button('更多操作').click();
    await button('设置').click();
    await button('清除全部缓存').click();
    await waitText('[data-panel-body]', '0 KiB');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('annouimo.reader.preferences.v1')).baselines['annouimo-web/website:dev']), first);
    await page.locator('[data-panel-close]').click();
    // Open while the public repository is still available, then explicitly recheck it.
    revoked = true;
    await page.locator('#git-branch .ann-select-trigger').click();
    await page.locator('#git-branch [data-value=":refresh"]').click();
    await page.locator('[data-reading]').waitFor({ state: 'hidden' });
    await waitText('[data-notice]', '404');
    await followOwner('octocat');
    await page.locator('#reader-repository .ann-select-trigger').click();
    await page.getByRole('group',{name:'关注的所有者',exact:true}).locator('[data-value="owner:octocat"]').waitFor();
    await page.keyboard.press('Escape');
    await button('更多操作').click();await button('设置').click();
    await button('取消关注 octocat').waitFor();
    assert.ok((await preferences()).owners.includes('octocat'));
    await page.locator('[data-panel-close]').click();
    assert.notEqual((await preferences()).lastReading.repo,'octocat');

    // 认证和时间清理在空工作区进行；不把模拟凭证写入普通偏好或阅读链接。
    await page.goto(appUrl+'?branch=dev');
    await button('更多操作').click();await button('设置').click();
    const tokenField=page.getByLabel('GitHub Token',{exact:true});
    await tokenField.waitFor({state:'hidden'});await button('配置 Token').click();
    await tokenField.fill('fixture_invalid');await button('验证并启用').click();
    await waitText('[data-panel-body]','Token 无效');
    assert.equal(await page.evaluate(()=>localStorage.getItem('annouimo.reader.github-token.v1')),null);
    await tokenField.fill('fixture_token');await button('验证并启用').click();
    await waitText('[data-panel-body]','Token 已启用');
    assert.equal(await page.evaluate(()=>localStorage.getItem('annouimo.reader.github-token.v1')),'fixture_token');
    assert.ok(!(await page.evaluate(()=>localStorage.getItem('annouimo.reader.preferences.v1'))).includes('fixture_token'));
    await page.reload();await button('更多操作').click();await button('设置').click();
    await waitText('[data-panel-body]','Token 认证');
    await tokenField.waitFor({state:'hidden'});await button('更换 Token').click();
    assert.equal(await tokenField.inputValue(),'');await button('更换 Token').click();
    await button('刷新额度').click();await waitText('[data-reader-quota]','5,000');
    // 写入已有缓存结构的两条记录，验证真正的 IndexedDB 年龄清理。
    await page.evaluate(async()=>{
      const db=await new Promise((ok,fail)=>{const r=indexedDB.open('annouimo-reader',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});
      await new Promise((ok,fail)=>{const tx=db.transaction('objects','readwrite'),store=tx.objectStore('objects');
        store.put({key:'fixture-old',value:'old',size:5,touched:Date.now()-45*86400000});
        store.put({key:'fixture-recent',value:'recent',size:8,touched:Date.now()});
        tx.oncomplete=ok;tx.onerror=()=>fail(tx.error);
      });db.close();
    });
    await page.getByRole('combobox',{name:/缓存未使用时间/}).click();
    await page.getByRole('option',{name:'7 天未使用'}).click();
    await waitText('[data-cache-old]','1 KiB');await button('清理旧缓存').click();
    await waitText('[data-cache-old]','0 KiB');
    const cached=await page.evaluate(async()=>{
      const db=await new Promise(ok=>{const r=indexedDB.open('annouimo-reader',1);r.onsuccess=()=>ok(r.result);});
      const keys=await new Promise(ok=>{const r=db.transaction('objects').objectStore('objects').getAllKeys();r.onsuccess=()=>ok(r.result);});db.close();return keys;
    });
    assert.ok(!cached.includes('fixture-old'));assert.ok(cached.includes('fixture-recent'));
    assert.equal(await page.evaluate(()=>localStorage.getItem('annouimo.reader.github-token.v1')),'fixture_token');
    await button('移除 Token').click();await waitText('[data-panel-body]','恢复匿名访问');
    assert.equal(await page.evaluate(()=>localStorage.getItem('annouimo.reader.github-token.v1')),null);
    await page.locator('[data-panel-close]').click();
    assert.deepEqual(errors, []);
    // Preview route reuses Reader components and must not use the GitHub API.
    const requestCount = requests.length;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base + 'design/reader-git/');
    const git = page.locator('[data-git-panel]');
    await button('版本历史').click();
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
      assert.ok(layout.every(row=>row.separate && row.aligned && row.height>=40),JSON.stringify(layout));
    };
    await git.locator('[data-commit="d400001"]').waitFor();
    await verifyGraph();
    await git.locator('[data-commit="d400001"]').click();
    await git.waitFor({state:'hidden'});
    await button('阅读最新版').click();
    await page.locator('[data-file] .reader-diff').waitFor();
    await page.locator('[data-file] .reader-diff').waitFor();
    // Closing the side panel changes the available width; let ResizeObserver
    // finish the responsive layout before checking node geometry and colors.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const node = path=>page.locator('[data-node="demo/reader/'+path+'"]:visible').first();
    const src=node('src');
    assert.equal(await src.locator('.reader-change-counts').count(),0);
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
      const iconColor=actual.scheme==='dark'?'rgb(144, 185, 228)':'rgb(66, 108, 154)';
      assert.deepEqual(actual.colors,expected.map(color=>[color,iconColor,color]),JSON.stringify(actual));
      assert.deepEqual(actual.counts,[]);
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
    await page.setViewportSize({ width: 390, height: 844 });
    await button('版本历史').click();
    await git.waitFor();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await verifyGraph();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await button('关闭版本历史').click();
    assert.equal(requests.length, requestCount);
    assert.deepEqual(errors, []);
    console.log('Reader real Git graph, multi-head pagination, fixed snapshots, comparison, deleted files, cache, safe rendering and narrow layout verified');
  }
} finally {
  await browser?.close();
  server.close();
}
