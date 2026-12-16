import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const writingCategories=JSON.parse(await readFile(new URL('../../src/public/sections/writing/generated/categories.json',import.meta.url),'utf8'));

export async function checkWriting(page, base, checkTopbar) {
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
  }
  // The fixture exists only while the old notes source is awaiting migration.
  const info=JSON.parse(await readFile(new URL('../../dist/preview/public/build-info.json',import.meta.url),'utf8'));
  if(info.fixtures.includes('notes')){
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'public/writing/research/html-embed-preview/');
    const embeds=page.locator('iframe.ann-embed');
    assert.equal(await embeds.count(),2);
    assert.equal((await page.locator('article .meta').first().textContent()).trim(),'2026-12-16');
    await page.goto(base+'public/writing/research/');
    const entry=page.locator('.publication-entry').filter({has:page.getByRole('link',{name:'HTML 嵌入实验（仅开发预览）',exact:true})});
    assert.equal((await entry.locator('.meta').textContent()).trim(),'12-16');
    await page.goto(base+'public/writing/research/html-embed-preview/');
    const wave=embeds.nth(0), height=embeds.nth(1);
    await wave.scrollIntoViewIfNeeded();
    const waveFrame=page.frameLocator('iframe.ann-embed').nth(0);
    await waveFrame.locator('canvas').waitFor();
    await waveFrame.locator('input').evaluate(el=>{el.value='1.5';el.dispatchEvent(new Event('input',{bubbles:true}));});
    assert.equal(await waveFrame.locator('output').textContent(),'1.50');
    await waveFrame.getByRole('button',{name:'重置'}).click();
    assert.equal(await waveFrame.locator('output').textContent(),'0.00');
    for(const colorScheme of ['light','dark']){
      await page.emulateMedia({colorScheme});
      await page.waitForFunction(()=>{
        const f=document.querySelector('iframe.ann-embed');
        return !!f?.contentDocument?.body && getComputedStyle(document.body).color===f.contentWindow.getComputedStyle(f.contentDocument.body).color;
      });
      const size=await wave.boundingBox();
      assert.ok(size.width<=390);
    }
    await height.scrollIntoViewIfNeeded();
    const heightFrame=page.frameLocator('iframe.ann-embed').nth(1);
    const summary=heightFrame.getByText('展开说明');
    await summary.waitFor();
    const syncHeight=()=>page.waitForFunction(()=>{
      const f=document.querySelectorAll('iframe.ann-embed')[1];
      return !!f?.contentDocument?.body && Math.abs(f.getBoundingClientRect().height-Math.ceil(f.contentDocument.body.getBoundingClientRect().height))<=2;
    });
    await syncHeight();
    const before=(await height.boundingBox()).height;
    await summary.click();
    await syncHeight();
    assert.ok((await height.boundingBox()).height>before+30);
    await summary.click();
    await syncHeight();
    assert.ok(Math.abs((await height.boundingBox()).height-before)<=2);
    await page.emulateMedia({colorScheme:'no-preference'});
  }

}
