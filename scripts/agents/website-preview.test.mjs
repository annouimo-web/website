// 在同一预览服务器和浏览器会话中检查公共导航及各栏目。
import { checkCatalog } from './catalog.test.mjs';
import { checkWriting, checkInlineContent } from './writing-preview.test.mjs';
import { checkGallery } from './gallery-preview.test.mjs';
import { chromium, webkit } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('dist/preview');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if(!url.pathname.startsWith('/website/')) throw Error('outside preview');
    let path=resolve(root,decodeURIComponent(url.pathname.slice('/website/'.length)));
    if(path!==root&&!path.startsWith(root+'/')) throw Error('outside root');
    if(url.pathname.endsWith('/')) path+='/index.html';
    res.setHeader('Content-Type',mime[extname(path)]??'application/octet-stream');
    res.end(await readFile(path));
  } catch { res.statusCode=404; res.end('not found'); }
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/website/';
let browser;
try {
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  // 预览入口由公共 Site 提供，正式页面布局不依赖它。
  for(const route of ['public/','admin/','public/software/','public/research/','admin/gallery/library/','design/gallery-progress/']){
    await page.goto(base+route);
    const back=page.getByRole('link',{name:'返回工程预览首页',exact:true});
    assert.equal(await back.getAttribute('href'),'/website/');
    await back.click();
    assert.equal(page.url(),base);
    assert.equal(await page.locator('[data-preview-return]').count(),0);
  }
  await checkCatalog(page, base);
  await page.setViewportSize({width:1280,height:844});
  for(const [route,expected] of [['public/writing/',1080],['public/software/',1080],['public/gallery/',1080],['admin/gallery/library/',1080],['admin/gallery/',720],['admin/gallery/work/?id=demo-02',720],['admin/gallery/collections/item/?id=demo-collection',720]]){
    await page.goto(base+route);
    const main=await page.locator('main').boundingBox();
    const top=await page.locator('.topbar-inner').boundingBox();
    assert.ok(Math.abs(main.width-expected)<2,route+' content width');
    assert.ok(Math.abs(top.width-1080)<2,route+' topbar width');
    if(expected===1080)assert.ok(Math.abs(top.x-main.x)<2,route+' alignment');
  }
  // 两个独立应用入口使用相同主页组件，而非栏目内部顶栏。
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});
    await page.goto(base+'public/');
    assert.equal(await page.locator('.home-identity h1').textContent(),'Annouimo');
    const publicGeometry=await page.locator('.home').boundingBox();
    const publicEntry=await page.locator('.home-entry').first().boundingBox();
    await page.goto(base+'admin/');
    assert.equal(await page.locator('.home-identity h1').textContent(),'管理端');
    const adminGeometry=await page.locator('.home').boundingBox();
    const adminEntry=await page.locator('.home-entry').first().boundingBox();
    assert.equal(adminGeometry.x,publicGeometry.x);
    assert.equal(adminGeometry.width,publicGeometry.width);
    assert.equal(adminEntry.y,publicEntry.y);
    assert.equal(adminEntry.width,publicEntry.width);
    await page.getByRole('navigation',{name:'管理应用'}).getByRole('link',{name:'陈列室 作品与进度管理'}).click();
    assert.equal(await page.locator('main .page-heading h1:visible').textContent(),'陈列室');
  }
  // 所有栏目共享单行顶栏；默认视图由面包屑返回。
  async function checkTopbar(width,path,allowScroll=false) {
    const geometry=await page.evaluate(()=>{
      const crumbs=document.querySelector('.topbar-breadcrumb').getBoundingClientRect();
      const navEl=document.querySelector('.topbar-navigation');
      const nav=navEl.getBoundingClientRect();
      const row=document.querySelector('.topbar-inner').getBoundingClientRect();
      return {sameRow:Math.abs((crumbs.top+crumbs.bottom)/2-(nav.top+nav.bottom)/2)<2,
        rightAligned:Math.abs(nav.right-row.right)<2, nonoverlap:crumbs.right<=nav.left+1,
        itemsFit:navEl.scrollWidth<=navEl.clientWidth+2};
    });
    const {itemsFit,...alignment}=geometry;
    assert.deepEqual(alignment,{sameRow:true,rightAligned:true,nonoverlap:true},'navigation at '+width+' '+path);
    if(!allowScroll)assert.ok(itemsFit,'navigation fits at '+width+' '+path);
    else {
      const nav=page.getByRole('navigation',{name:'栏目导航'});
      for(const button of await nav.getByRole('button').all()){
        await button.scrollIntoViewIfNeeded();
        await button.click({trial:true});
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'gallery navigation must not overflow viewport');
    }
  }
  await checkWriting(page, base, checkTopbar);
  await checkGallery(page, base, checkTopbar);
  assert.deepEqual(errors,[]);
  console.log('Website browser workflow passed');
  await browser.close();
  browser=await webkit.launch({headless:true});
  const webkitPage=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  const webkitErrors=[];
  webkitPage.on('pageerror',error=>webkitErrors.push(error.message));
  await checkInlineContent(webkitPage,base,'webkit');
  assert.deepEqual(webkitErrors,[]);
  console.log('WebKit inline content workflow passed');
} finally { await browser?.close(); await new Promise(r=>server.close(r)); }
