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
 await click('annouimo-web');await click('annouimo-web/website');await click('annouimo-web/website/src');await click('annouimo-web/website/src/shared');await click('annouimo-web/website/src/shared/design');await click('annouimo-web/website/src/shared/design/layout');await click('annouimo-web/website/src/shared/design/layout/Page.astro');
 assert.equal(await page.locator('[data-filename]').textContent(),'Page.astro');assert.ok(await page.locator('[data-file] pre').count());
 assert.ok(await page.locator('[data-tree]').isVisible());
 await page.getByRole('button',{name:'全屏',exact:true}).click();assert.equal(await page.locator('[data-navigation]').isVisible(),false);
 await page.getByRole('button',{name:'退出全屏',exact:true}).click();
 await page.getByRole('button',{name:'关闭文件'}).click();assert.equal(await page.locator('[data-reading]').isVisible(),false);
 await page.getByRole('button',{name:'总览',exact:true}).click();await click('Annouimo');await click('Annouimo/electric-propulsion-lab');await click('Annouimo/electric-propulsion-lab/projects');await click('Annouimo/electric-propulsion-lab/projects/minimal-pic');await click('Annouimo/electric-propulsion-lab/projects/minimal-pic/README.md');assert.ok(await page.locator('[data-file] .prose').count());
 await page.getByRole('button',{name:'源码',exact:true}).click();assert.ok(await page.locator('[data-file] pre').count());
 await page.setViewportSize({width:390,height:844});await page.locator('[data-navigation]').waitFor({state:'hidden'});await page.getByRole('button',{name:'关闭文件'}).click();assert.ok(await page.locator('[data-navigation]').isVisible());assert.deepEqual(errors,[]);
 console.log('Reader navigation, compression, source, Markdown and narrow layout verified');
}finally{await browser?.close();server.close()}
