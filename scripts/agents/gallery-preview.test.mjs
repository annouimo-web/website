// 使用构建后的真实页面，在同一浏览器中走通清单、首页、详情和公开目录。
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('dist/preview');
const writingCategories=JSON.parse(await readFile(new URL('../../src/public/sections/writing/generated/categories.json',import.meta.url),'utf8'));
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
  // 预览入口由公共 Site 提供，正式页面布局不依赖它。
  for(const route of ['public/','admin/','public/software/','public/research/','admin/gallery/library/','design/gallery-progress/']){
    await page.goto(base+route);
    const back=page.getByRole('link',{name:'返回工程预览首页',exact:true});
    assert.equal(await back.getAttribute('href'),'/website/');
    await back.click();
    assert.equal(page.url(),base);
    assert.equal(await page.locator('[data-preview-return]').count(),0);
  }
  const catalog=JSON.parse(await readFile(new URL('../../src/public/sections/catalog.json', import.meta.url),'utf8'));
  for(const [section,projects] of Object.entries(catalog)){
    await page.goto(base+'public/'+section+'/');
    const rows=page.locator('main .entry-list').getByRole('listitem');
    assert.equal(await rows.count(),projects.length,section);
    for(const [index,project] of projects.entries()){
      const row=rows.nth(index);
      assert.equal(await row.locator('.home-entry-name').textContent(),project.name);
      assert.equal(await row.locator('.home-entry-description').textContent(),project.description);
      const repo='https://github.com/'+project.repository;
      const download=repo+(project.release==='all'?'/releases':'/releases/latest');
      const links=section==='software'?[download,download,repo]:[repo,repo];
      assert.deepEqual(await row.getByRole('link').evaluateAll(items=>items.map(a=>a.href)),links,project.name);
    }
  }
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
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});
    await page.goto(base+'public/writing/');
    let nav=page.getByRole('navigation',{name:'栏目导航'});
    assert.deepEqual(await nav.getByRole('link').allTextContents(),writingCategories.map(category=>category.name));
    assert.equal(await nav.locator('[aria-current]').count(),0);
    assert.equal(await page.locator('main .page-heading h1:visible').textContent(),'写作');
    if(writingCategories.length){
      const category=writingCategories[0];
      await checkTopbar(width,'writing');
      const link=nav.getByRole('link',{name:category.name,exact:true});
      assert.equal(await link.getAttribute('href'),'/website/public/writing/'+category.slug+'/');
      await link.click();
      assert.equal(await nav.locator('[aria-current]').textContent(),category.name);
      await checkTopbar(width,'writing category');
      assert.equal(await page.locator('main .page-heading h1:visible').textContent(),category.name);
      await page.getByRole('navigation',{name:'当前位置'}).getByRole('link',{name:'写作',exact:true}).click();
      assert.equal(await nav.locator('[aria-current]').count(),0);
      const first=page.locator('.publication-entry a').first();
      await first.waitFor();
      const articleTitle=await first.textContent();
      await first.click();
      assert.equal(await nav.locator('[aria-current="location"]').count(),1);
      assert.equal(await page.locator('main article h1').textContent(),articleTitle);
      await checkTopbar(width,'article');
    }
    await page.goto(base+'public/gallery/');
    nav=page.getByRole('navigation',{name:'栏目导航'});
    await page.locator('[data-public-gallery][data-loaded]').waitFor();
    assert.equal(await nav.getByRole('button',{name:'全部',exact:true}).count(),0);
    await checkTopbar(width,'public gallery',true);
    assert.equal(await page.locator('main .page-heading h1:visible').textContent(),'陈列室');
    const all=await page.locator('[data-work]:visible').count();
    await nav.getByRole('button',{name:'图书',exact:true}).click();
    assert.equal(await nav.locator('[aria-pressed="true"]').textContent(),'图书');
    assert.equal(await page.locator('#gallery-title').textContent(),'图书');
    assert.ok(await page.locator('[data-work]:visible').count()>12);
    assert.equal(new URL(page.url()).searchParams.get('type'),'图书');
    await page.reload();await page.locator('[data-public-gallery][data-loaded]').waitFor();
    assert.equal(await page.locator('#gallery-title').textContent(),'图书');
    await page.getByRole('navigation',{name:'当前位置'}).getByRole('link',{name:'陈列室',exact:true}).click();
    assert.equal(await nav.locator('[aria-pressed="true"]').count(),0);
    assert.equal(await page.locator('[data-work]:visible').count(),all);
    assert.ok(await page.locator('[data-category]').count()>=5);
    for(const group of await page.locator('[data-category]').all())assert.ok(await group.locator('[data-work]').count()<=12);
  }
  // 管理页面的功能选择与具体对象保持独立。
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});
    for(const [path,active] of [['',null],['library/','作品库'],['collections/','清单'],['collections/item/?id=demo-collection','清单'],['maintenance/','维护'],['work/?id=demo-02',null]]){
      await page.goto(base+'admin/gallery/'+path);
      const nav=page.getByRole('navigation',{name:'栏目导航'});
      assert.deepEqual(await nav.getByRole('link').allTextContents(),['作品库','清单','维护']);
      await checkTopbar(width,path);
      const selected=nav.locator('[aria-current]');
      assert.equal(await selected.count(),active?1:0);
      if(active) assert.equal(await selected.textContent(),active);
      if(path.startsWith('work/')){
        await page.waitForFunction(()=>document.querySelector('#gallery-object-crumb')?.textContent==='科学革命的结构');
        assert.equal(await page.locator('#gallery-object-crumb').isVisible(),width>700);
        assert.equal(await page.locator('[data-source-nav]').isVisible(),false);
      }
      if(path.startsWith('collections/item/'))await page.waitForFunction(()=>document.querySelector('main h1')?.textContent==='阅读清单示例');
      const expectedTitle=path==='library/'?'作品库':path==='collections/'?'清单':path==='collections/item/?id=demo-collection'?'阅读清单示例':path==='maintenance/'?'维护':path.startsWith('work/')?'科学革命的结构':'陈列室';
      assert.equal(await page.locator('main .page-heading h1:visible').textContent(),expectedTitle);
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'admin/gallery/');
  await page.locator('progress-control[data-work-id="demo-02"] [data-cells] button').first().waitFor();
  await page.getByRole('link',{name:'清单',exact:true}).click();
  await page.getByRole('link',{name:'阅读清单示例'}).click();
  await page.getByRole('link',{name:'物理世界奇遇记',exact:true}).first().click();
  assert.equal(await page.locator('[data-start-form]').count(),0);
  await page.locator('[data-start]').click();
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
  await page.goto(base+'admin/gallery/work/?id=demo-03');
  await page.getByRole('button',{name:'移出首页',exact:true}).click();
  await page.getByRole('button',{name:'再次开始',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-feedback]').textContent==='已模拟开始');
  assert.equal(await page.locator('[data-experiences] details').count(),2);
  assert.equal(await page.getByRole('button',{name:'移出首页',exact:true}).count(),1);
  await page.goto(base+'admin/gallery/');
  await page.locator('progress-control[data-work-id="demo-03"]').waitFor();
  assert.deepEqual(JSON.parse(await page.locator('progress-control[data-work-id="demo-03"]').getAttribute('data-scale')),{unit:'章',total:12});
  assert.equal(await page.locator('progress-control[data-work-id="demo-03"] [data-number]').textContent(),'0');
  await page.goto(base+'admin/gallery/work/?id=demo-07');
  await page.getByRole('button',{name:'再次开始',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-feedback]').textContent==='已模拟开始');
  assert.equal(await page.getByRole('button',{name:'记录进度',exact:true}).count(),0);
  await page.goto(base+'admin/gallery/');
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[data-reset]').click();
  await page.goto(base+'public/gallery/');
  await page.locator('[data-public-gallery][data-loaded]').waitFor();
  assert.equal(await item.count(),0);
  await page.goto(base+'admin/gallery/collections/');
  await page.locator('[data-collection-edit]').click();
  await page.locator('input[name="name"]').fill('回归清单');
  await page.locator('textarea[name="content"]').fill('## 示例\n\n**{{work:demo-02}}** 与 `{{work:demo-03}}`\n\n| A | B |\n|---|---|\n| 1 | 2 |');
  await page.locator('[data-collection-form] button[type=submit]').click();
  await page.locator('[data-collection-content] strong a').waitFor();
  assert.equal(await page.locator('[data-collection-content] strong a').textContent(),'科学革命的结构');
  assert.equal(await page.locator('[data-collection-content] code').textContent(),'{{work:demo-03}}');
  assert.equal(await page.locator('[data-collection-content] table').count(),1);
  await page.locator('[data-collection-edit]').click();
  await page.locator('input[name="name"]').fill('回归清单已修改');
  await page.locator('[data-collection-form] button[type=submit]').click();
  await page.waitForFunction(()=>document.querySelector('main h1')?.textContent==='回归清单已修改');
  await page.locator('[data-collection-menu] summary').click();
  await page.locator('[data-collection-archive]').click();
  await page.waitForFunction(()=>document.querySelector('[data-collection-archive]')?.textContent==='恢复清单');
  await page.locator('[data-collection-menu] summary').click();
  await page.locator('[data-collection-archive]').click();
  await page.waitForFunction(()=>document.querySelector('[data-collection-archive]')?.textContent==='归档清单');
  // 维护预览：整份审核、导入、错误回传、失败后的安全重试。
  await page.goto(base+'admin/gallery/maintenance/');
  await page.locator('[data-example="success"]').click();
  const sample=await page.locator('[data-plan]').inputValue();
  await page.locator('[data-preview]').click();
  await page.locator('[data-review]').waitFor();
  await page.locator('[data-difference] .maintenance-markdown strong').first().waitFor();
  assert.match(await page.locator('[data-summary]').textContent(),/新增 1 项 · 修改 5 项 · 删除 2 项/);
  assert.equal(await page.locator('[data-difference] .maintenance-group').count(),6);
  assert.equal(await page.locator('[data-difference] .maintenance-operation[data-operation="delete"]').count(),2);
  assert.match(await page.locator('[data-difference] .maintenance-markdown strong').textContent(),/科学革命的结构/);
  assert.equal(await page.locator('[data-difference] input').count(),0);
  await page.locator('[data-return]').click();
  assert.equal(await page.locator('[data-plan]').inputValue(),sample);
  await page.locator('[data-file]').setInputFiles({name:'plan.json',mimeType:'application/json',buffer:Buffer.from(sample)});
  await page.locator('[data-preview]').click();
  await page.locator('[data-confirm]').click();
  assert.equal(await page.locator('[data-confirm]').isDisabled(),true);
  await page.locator('[data-result]').waitFor();
  assert.equal(await page.locator('[data-result-title]').textContent(),'修改已完成');
  for(const [scenario,title] of [['invalid','校验失败'],['conflict','存在冲突']]){
    await page.locator('[data-example="'+scenario+'"]').click();
    await page.locator('[data-preview]').click();
    assert.equal(await page.locator('[data-result-title]').textContent(),title);
    assert.equal(await page.locator('[data-copy]').isVisible(),true);
  }
  for(const [scenario,title] of [['stale','审核已过期'],['before-failed','执行前备份失败'],['unconfirmed','执行结果未知'],['unchanged','无需修改'],['after-failed','修改已完成，后备份失败']]){
    await page.locator('[data-example="'+scenario+'"]').click();
    await page.locator('[data-preview]').click();
    await page.locator('[data-confirm]').click();
    await page.locator('[data-result]').waitFor();
    assert.equal(await page.locator('[data-result-title]').textContent(),title);
    assert.equal(await page.locator('[data-confirm]').isVisible(),false);
    assert.equal(await page.locator('[data-retry]').isVisible(),scenario==='after-failed');
  }
  await page.locator('[data-retry]').click();
  await page.waitForFunction(()=>document.querySelector('[data-result-title]').textContent==='修改已完成');
  await page.locator('[data-backup]').click();
  await page.waitForFunction(()=>document.querySelector('[data-backup-result]').textContent.includes('模拟备份成功'));
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});
    await page.locator('[data-example="success"]').click();
    await page.locator('[data-preview]').click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'maintenance horizontal overflow '+width);
  }
  assert.deepEqual(errors,[]);
  console.log('Gallery browser workflow passed');
} finally { await browser?.close(); await new Promise(r=>server.close(r)); }
