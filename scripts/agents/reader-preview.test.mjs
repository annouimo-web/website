import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('dist/preview');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');if(!u.pathname.startsWith('/website/'))throw Error('path');let p=resolve(root,decodeURIComponent(u.pathname.slice('/website/'.length)));if(!p.startsWith(root+'/'))throw Error('path');if(u.pathname.endsWith('/'))p+='/index.html';res.setHeader('Content-Type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p))}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch();const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/website/reader/');
 const click=async id=>page.locator('[data-node='+JSON.stringify(id)+']:visible').first().click();
 assert.equal(await page.locator('.reader-column').count(),1);
 assert.equal(await page.locator('[data-node="annouimo-web"]').count(),0);
 assert.equal(await page.locator('[data-breadcrumb]').isVisible(),false);
 assert.equal(await page.locator('.reader-column-title').count(),0);
 assert.equal(await page.locator('#reader-org .ann-select-trigger').evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
 async function checkMenu(id){
  const select=page.locator('#'+id);
  await select.locator('[role="combobox"]').click();
  const rect=await select.locator('[role="listbox"]').boundingBox();
  assert.ok(rect.x>=0&&rect.x+rect.width<=page.viewportSize().width+1,'menu horizontal viewport');
  assert.ok(rect.y>=0&&rect.y+rect.height<=page.viewportSize().height+1,'menu vertical viewport');
  await select.locator('[role="combobox"]').press('Escape');
 }
 await checkMenu('reader-org');await checkMenu('reader-repository');await checkMenu('reader-version');
 await page.locator('#reader-repository [role="combobox"]').click();
 await page.locator('#reader-repository [role="option"][data-value="annouimo-web/reader"]').click();
 assert.equal(await page.locator('[data-single-version]').textContent(),'dev/native');
 await page.locator('#reader-repository [role="combobox"]').click();
 await page.locator('#reader-repository [role="option"][data-value="annouimo-web/website"]').click();
 await click('annouimo-web/website/src');await click('annouimo-web/website/src/shared');await click('annouimo-web/website/src/shared/design');await click('annouimo-web/website/src/shared/design/layout');await click('annouimo-web/website/src/shared/design/layout/Page.astro');
 assert.equal(await page.locator('[data-filename]').textContent(),'Page.astro');assert.ok(await page.locator('[data-file] pre').count());
 assert.ok(await page.locator('[data-tree]').isVisible());
 assert.ok((await page.locator('[data-reading]').boundingBox()).width<=701);
 assert.equal(await page.locator('[data-file]').evaluate(e=>e.classList.contains('is-wrapped')),true);
 await page.getByRole('button',{name:'全屏',exact:true}).click();assert.equal(await page.locator('[data-navigation]').isVisible(),false);
 await page.getByRole('button',{name:'退出全屏',exact:true}).click();
 await page.getByRole('button',{name:'关闭文件'}).click();assert.equal(await page.locator('[data-reading]').isVisible(),false);
 await page.locator('#reader-org [role="combobox"]').click();
 await page.locator('#reader-org [role="option"][data-value="Annouimo"]').click();
 assert.equal(await page.locator('[data-repository]').isVisible(),false);
 assert.equal(await page.locator('[data-single-repository]').textContent(),'electric-propulsion-lab');
 assert.equal(await page.locator('[data-version]').isVisible(),false);
 assert.equal(await page.locator('[data-single-version]').textContent(),'main');
 await click('Annouimo/electric-propulsion-lab/projects');await click('Annouimo/electric-propulsion-lab/projects/minimal-pic');await click('Annouimo/electric-propulsion-lab/projects/minimal-pic/README.md');assert.ok(await page.locator('[data-file] .prose').count());
 await page.getByRole('button',{name:'源码',exact:true}).click();assert.ok(await page.locator('[data-file] pre').count());
 await page.setViewportSize({width:390,height:844});await page.locator('[data-navigation]').waitFor({state:'hidden'});await page.getByRole('button',{name:'关闭文件'}).click();assert.ok(await page.locator('[data-navigation]').isVisible());await checkMenu('reader-org');
 await page.locator('#reader-org [role="combobox"]').click();
 await page.locator('#reader-org [role="option"][data-value="annouimo-web"]').click();
 assert.equal(await page.locator('#reader-repository').getAttribute('data-value'),'annouimo-web/website');
 assert.ok(await page.locator('[data-node="annouimo-web/website/src/shared/design/layout/Page.astro"]').count());
 const base='http://127.0.0.1:'+server.address().port+'/website/';
 for(const [route,id] of [['admin/gallery/library/','library-type'],['design/','preview-theme'],['design/gallery-progress/','gallery-scenario']]){
  await page.goto(base+route);
  await page.locator('#'+id+' [role="combobox"]').waitFor();
  assert.equal(await page.locator('#'+id+' [role="combobox"]').evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
  await checkMenu(id);
 }
 assert.deepEqual(errors,[]);
 console.log('Reader navigation, compression, source, Markdown and narrow layout verified');
}finally{await browser?.close();server.close()}
