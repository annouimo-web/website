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
  await checkInlineContent(page,base);
}

// Validate the actual published articles at desktop and narrow viewport widths.
export async function checkInlineContent(page,base){
  await page.goto(base+'public/writing/');
  const urls=await page.locator('.publication-entry a').evaluateAll(links=>links.map(link=>link.href));
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});
    let htmlCount=0,svgCount=0;
    for(const url of urls){
      const requests=[];
      const observe=request=>requests.push(request.url());
      page.on('request',observe);
      try{
        await page.emulateMedia({colorScheme:'light'});
        const response=await page.goto(url,{waitUntil:'load'});
        const raw=await response.text();
        assert.equal(await page.locator('.prose iframe').count(),0);
        const embeds=page.locator('.prose [data-inline-kind="html"]');
        const figures=page.locator('.prose [data-inline-kind="svg"]');
        htmlCount+=await embeds.count();svgCount+=await figures.count();
        if(await embeds.count()+await figures.count())assert.match(raw,/shadowrootmode="open"/);
        // Before any scroll or interaction: every graph and all HTML must be ready.
        for(const host of await embeds.all()){
          assert.ok(await host.evaluate(el=>!!el.shadowRoot&&el.getBoundingClientRect().height>0));
          const continuity=host.locator('continuity-box');
          if(await continuity.count())await host.locator('.main-plot .function-path').waitFor({state:'attached'});
          const field=host.locator('.maxwell-lab[data-kind="field"]');
          if(await field.count())await field.locator('[data-plot] line').first().waitFor({state:'attached'});
          const wave=host.locator('.maxwell-lab[data-kind="wave"]');
          if(await wave.count())await wave.locator('[data-wave] path').first().waitFor({state:'attached'});
          const bounds=await host.boundingBox();assert.ok(bounds.width<=width&&bounds.height>0);
        }
        for(const host of await figures.all()){
          assert.ok(await host.evaluate(el=>{const svg=el.shadowRoot?.querySelector('svg');return !!svg&&svg.getBoundingClientRect().height>0&&svg.getBoundingClientRect().width<=innerWidth}));
        }
        assert.equal(await page.evaluate(()=>scrollY),0);
        assert.ok(!requests.some(url=>/\/content-assets\/.*\.(?:html?|svg)(?:[?#]|$)/i.test(url)),requests.join('\n'));
        const bitmaps=page.locator('.prose img[src*="/content-assets/"]');
        for(const image of await bitmaps.all()){await image.scrollIntoViewIfNeeded();await image.evaluate(el=>el.decode());assert.ok(await image.evaluate(el=>el.naturalWidth>0));}
        for(const host of await embeds.all()){
          const continuity=host.locator('continuity-box');
          if(await continuity.count()){
            if(await continuity.getAttribute('data-kind')==='square'){
              const right=host.getByRole('button',{name:'小框右移'});
              for(let step=0;step<18&&await continuity.getAttribute('data-state')!=='failed';step++)await right.click();
              assert.equal(await continuity.getAttribute('data-state'),'failed');
              await host.getByRole('button',{name:'收窄'}).click();
              assert.equal(await continuity.getAttribute('data-state'),'safe');
              for(let step=0;step<18&&await continuity.getAttribute('data-state')!=='failed';step++)await right.click();
              assert.equal(await continuity.getAttribute('data-state'),'failed');
            }else{
              const delta=host.locator('[data-delta]');
              const before=await delta.textContent();
              const narrow=host.getByRole('button',{name:'收窄'});
              const widen=host.getByRole('button',{name:'加宽'});
              if(await narrow.isEnabled()){await narrow.click();assert.notEqual(await delta.textContent(),before);}
              else if(await widen.isEnabled()){await widen.click();assert.notEqual(await delta.textContent(),before);}
            }
            await host.getByRole('button',{name:'重置'}).click();
          }
          const field=host.locator('.maxwell-lab[data-kind="field"]');
          if(await field.count()){await host.locator('[data-field="both"]').click();assert.match(await host.locator('[data-result]').textContent(),/散度为 2，旋度为 2/);}
          const cap=host.locator('.maxwell-lab[data-kind="capacitor"]');
          if(await cap.count()){await host.locator('[data-surface="two"]').click();assert.match(await host.locator('[data-result]').textContent(),/传导电流为 0/);}
          const wave=host.locator('.maxwell-lab[data-kind="wave"]');
          if(await wave.count()){
            await host.locator('[data-phase]').evaluate(el=>{el.value='1.5';el.dispatchEvent(new Event('input',{bubbles:true}));});
            assert.equal(await host.locator('[data-time]').textContent(),'1.50');
            await host.locator('[data-wave-reset]').click();assert.equal(await host.locator('[data-time]').textContent(),'0.00');
          }
        }
        // All hosts independently inherit the document's theme.
        for(const scheme of ['light','dark']){
          await page.emulateMedia({colorScheme:scheme});
          for(const host of await embeds.all())assert.ok(await host.evaluate(el=>getComputedStyle(el).color===getComputedStyle(document.body).color));
          for(const figure of await figures.all())assert.ok(await figure.evaluate(el=>{const svg=el.shadowRoot.querySelector('svg');return !!getComputedStyle(svg).color}));
        }
        await page.emulateMedia({colorScheme:'no-preference'});
        const fold=page.locator('.prose details.callout').first();
        if(await fold.count()){await fold.locator('summary').click();assert.ok(await fold.evaluate(el=>el.open));await fold.locator('summary').click();}
      }finally{page.off('request',observe);}
    }
    assert.equal(htmlCount,10);assert.equal(svgCount,18);
    console.log('INLINE CONTENT',JSON.stringify({width,htmlCount,svgCount}));
  }
}
