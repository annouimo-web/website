// 使用构建后的真实页面，在同一浏览器中走通清单、首页、详情和公开目录。
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('dist/preview');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'};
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
  await page.goto(base+'admin/gallery/');
  await page.locator('progress-control[data-work-id="demo-02"] [data-cells] button').first().waitFor();
  await page.getByRole('link',{name:'清单',exact:true}).click();
  await page.getByRole('link',{name:'阅读清单示例'}).click();
  await page.getByRole('link',{name:'物理世界奇遇记',exact:true}).first().click();
  await page.locator('[data-start]').click();
  await page.locator('[data-start-form] input[name="unit"]').fill('章');
  await page.locator('[data-start-form] input[name="total"]').fill('12');
  await page.locator('[data-start-form] button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-feedback]').textContent==='已模拟开始');
  await page.getByRole('link',{name:'陈列室',exact:true}).click();
  const control=page.locator('progress-control[data-work-id="demo-03"]');
  await control.locator('[data-position="3"]').click();
  await page.waitForFunction(()=>document.querySelector('progress-control[data-work-id="demo-03"] [data-number]').textContent==='3');
  await control.locator('[data-undo]').click();
  await page.waitForFunction(()=>document.querySelector('progress-control[data-work-id="demo-03"] [data-number]').textContent==='0');
  await control.locator('[data-position="3"]').click();
  await control.getByRole('link',{name:'物理世界奇遇记'}).click();
  await page.locator('[data-history] dd').first().waitFor();
  assert.equal(await page.locator('[data-history] dd').first().textContent(),'3 章');
  await page.goto(base+'public/gallery/');
  const item=page.locator('[data-work]').filter({hasText:'物理世界奇遇记'});
  await item.waitFor();
  assert.match(await item.textContent(),/3 \/ 12 章/);
  await page.goto(base+'admin/gallery/work/?id=demo-03');
  await page.locator('[data-complete]').click();
  await page.waitForFunction(()=>document.querySelector('[data-feedback]').textContent.includes('已模拟完成'));
  await page.goto(base+'admin/gallery/');
  await page.locator('[data-simple-template]').waitFor({state:'attached'});
  await page.locator('[data-home-works] article').filter({hasText:'物理世界奇遇记'}).getByText('✓ 已完成').waitFor();
  await page.goto(base+'public/gallery/');
  await item.waitFor();
  assert.equal(await item.locator('.work-progress').isVisible(),false);
  await page.goto(base+'admin/gallery/');
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[data-reset]').click();
  await page.goto(base+'public/gallery/');
  await page.waitForFunction(()=>document.querySelector('[data-count]').textContent.includes('部作品'));
  assert.equal(await item.count(),0);
  assert.deepEqual(errors,[]);
  console.log('Gallery browser workflow passed');
} finally { await browser?.close(); await new Promise(r=>server.close(r)); }
