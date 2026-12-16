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
  await checkInlinePrototype(page, base);
  // Validate real content rather than publishing a sample article.
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'public/writing/');
  const articleUrls=await page.locator('.publication-entry a').evaluateAll(links=>links.map(link=>link.href));
  for(const url of articleUrls){
    await page.goto(url);
    const images=page.locator('.prose img[src*="/content-assets/"]');
    for(const image of await images.all()){
      await image.scrollIntoViewIfNeeded();
      await image.evaluate(el=>el.decode());
      assert.ok(await image.evaluate(el=>el.naturalWidth>0));
    }
    const embeds=page.locator('iframe.ann-embed');
    for(let i=0;i<await embeds.count();i++){
      const frame=embeds.nth(i);
      await frame.scrollIntoViewIfNeeded();
      const child=page.frameLocator('iframe.ann-embed').nth(i);
      await page.waitForFunction(i=>{
        const f=document.querySelectorAll('iframe.ann-embed')[i];
        return !!f?.contentDocument?.body && f.contentDocument.URL!=='about:blank' && Math.abs(f.getBoundingClientRect().height-Math.ceil(f.contentDocument.body.getBoundingClientRect().height))<=2;
      },i);
      assert.ok((await frame.boundingBox()).width<=390);
      const continuity=child.locator('continuity-box');
      if(await continuity.count()){
        await child.locator('.main-plot .function-path').waitFor({state:'attached'});
        if(await continuity.getAttribute('data-kind')==='square'){
          const right=child.getByRole('button',{name:'小框右移'});
          for(let step=0;step<18 && await continuity.getAttribute('data-state')!=='failed';step++) await right.click();
          assert.equal(await continuity.getAttribute('data-state'),'failed');
          await child.getByRole('button',{name:'收窄'}).click();
          assert.equal(await continuity.getAttribute('data-state'),'safe');
          for(let step=0;step<18 && await continuity.getAttribute('data-state')!=='failed';step++) await right.click();
          assert.equal(await continuity.getAttribute('data-state'),'failed');
        }
        await child.getByRole('button',{name:'重置'}).click();
      }
      const field=child.locator('.maxwell-lab[data-kind="field"]');
      if(await field.count()){
        await child.locator('[data-field="both"]').click();
        assert.match(await child.locator('[data-result]').textContent(),/散度为 2，旋度为 2/);
      }
      const cap=child.locator('.maxwell-lab[data-kind="capacitor"]');
      if(await cap.count()){
        await child.locator('[data-surface="two"]').click();
        assert.match(await child.locator('[data-result]').textContent(),/传导电流为 0/);
      }
      const wave=child.locator('.maxwell-lab[data-kind="wave"]');
      if(await wave.count()){
        await child.locator('[data-phase]').evaluate(el=>{el.value='1.5';el.dispatchEvent(new Event('input',{bubbles:true}));});
        assert.equal(await child.locator('[data-time]').textContent(),'1.50');
        await child.locator('[data-wave-reset]').click();
        assert.equal(await child.locator('[data-time]').textContent(),'0.00');
      }
      for(const colorScheme of ['light','dark']){
        await page.emulateMedia({colorScheme});
        await page.waitForFunction(i=>{
          const f=document.querySelectorAll('iframe.ann-embed')[i];
          return !!f?.contentDocument?.body && getComputedStyle(document.body).color===f.contentWindow.getComputedStyle(f.contentDocument.body).color;
        },i);
      }
      await page.emulateMedia({colorScheme:'no-preference'});
    }
    const fold=page.locator('.prose details.callout').first();
    if(await fold.count()){
      await fold.locator('summary').click();
      assert.ok(await fold.evaluate(el=>el.open));
      await fold.locator('summary').click();
    }
  }
}


async function checkInlinePrototype(page, base) {
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});
    const requests=[];
    const observe=request=>requests.push(request.url());
    page.on('request',observe);
    try{
      const response=await page.goto(base+'public/writing/learning/uniform-continuity/',{waitUntil:'load'});
      const raw=await response.text();
      assert.match(raw,/data-inline-experiment="html"/);
      assert.match(raw,/shadowrootmode="open"/);
      const host=page.locator('[data-inline-experiment="html"]');
      const box=host.locator('continuity-box');
      await host.locator('.main-plot .function-path').waitFor({state:'attached'});
      // No scroll or separate HTML request is necessary to initialize the original experiment.
      assert.equal(await page.evaluate(()=>scrollY),0);
      assert.equal(requests.some(url=>url.endsWith('/square.html')),false);
      assert.ok(await host.evaluate(el=>!!el.shadowRoot && el.getBoundingClientRect().height>250));
      const bounds=await host.boundingBox();
      assert.ok(bounds.width<=width);
      const initial=await box.getAttribute('data-state');
      const right=host.getByRole('button',{name:'小框右移'});
      for(let step=0;step<18 && await box.getAttribute('data-state')!=='failed';step++) await right.click();
      assert.equal(await box.getAttribute('data-state'),'failed');
      await host.getByRole('button',{name:'收窄'}).click();
      assert.equal(await box.getAttribute('data-state'),'safe');
      await host.getByRole('button',{name:'重置'}).click();
      assert.equal(await box.getAttribute('data-state'),initial);
      const colors=[];
      for(const colorScheme of ['light','dark']){
        await page.emulateMedia({colorScheme});
        const color=await host.evaluate(el=>({
          body:getComputedStyle(document.body).color,
          host:getComputedStyle(el).color,
          curve:getComputedStyle(el.shadowRoot.querySelector('.function-path')).stroke
        }));
        assert.equal(color.host,color.body);
        colors.push(color.curve);
      }
      assert.notEqual(colors[0],colors[1]);
      await page.emulateMedia({colorScheme:'light'});
      console.log('INLINE HTML', JSON.stringify({width,height:bounds.height,initial,colors}));
      requests.length=0;
      const svgResponse=await page.goto(base+'public/writing/learning/maxwell-equations/',{waitUntil:'load'});
      assert.match(await svgResponse.text(),/data-inline-experiment="svg"/);
      const figure=page.locator('[data-inline-experiment="svg"]');
      assert.equal(await figure.locator('svg').count(),1);
      assert.equal(requests.some(url=>url.endsWith('/field.svg')),false);
      assert.equal(await page.evaluate(()=>scrollY),0);
      const sizes=await figure.evaluate(el=>{const svg=el.shadowRoot.querySelector('svg');return {width:svg.getBoundingClientRect().width,height:svg.getBoundingClientRect().height,marker:svg.querySelector('marker').id}});
      assert.ok(sizes.width>0&&sizes.width<=width&&sizes.height>0);
      assert.ok(Math.abs(sizes.height/sizes.width-337/640)<.02);
      const light=await figure.locator('svg text').first().evaluate(el=>getComputedStyle(el).fill);
      await page.emulateMedia({colorScheme:'dark'});
      const dark=await figure.locator('svg text').first().evaluate(el=>getComputedStyle(el).fill);
      assert.notEqual(light,dark);
      await page.emulateMedia({colorScheme:'no-preference'});
      console.log('INLINE SVG',JSON.stringify({width,...sizes,light,dark}));
    }finally{page.off('request',observe);}
  }
}
