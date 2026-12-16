import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkMath from 'remark-math';

const markdown=unified().use(remarkParse).use(remarkMath);
async function expectedEmbeds(url){
  const route=new URL(url).pathname.split('/writing/')[1].replace(/\/$/,'');
  const text=await readFile(new URL('../../src/public/sections/writing/generated/'+route+'.md',import.meta.url),'utf8');
  const counts={html:0,svg:0};
  function visit(node){
    if(node.type==='image'&&/^\/(?:website\/public\/)?content-assets\//.test(node.url)){
      const path=new URL(node.url,'https://content.invalid').pathname;
      if(/\.html?$/i.test(path))counts.html++;
      if(/\.svg$/i.test(path))counts.svg++;
    }
    for(const child of node.children||[])visit(child);
  }
  visit(markdown.parse(text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/,'')));
  return counts;
}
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
export async function checkInlineContent(page,base,engine='chromium'){
  await page.addInitScript(()=>{
    const supported=PerformanceObserver.supportedEntryTypes?.includes('layout-shift')||false;
    window.__inlineLayout={supported,entries:[]};
    if(supported)new PerformanceObserver(list=>{
      for(const entry of list.getEntries())if(!entry.hadRecentInput)window.__inlineLayout.entries.push({time:entry.startTime,value:entry.value});
    }).observe({type:'layout-shift',buffered:true});
  });
  await page.goto(base+'public/writing/');
  const urls=await page.locator('.publication-entry a').evaluateAll(links=>links.map(link=>link.href));
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});
    let htmlCount=0,svgCount=0;
    for(const url of urls){
      const expected=await expectedEmbeds(url);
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
        assert.equal(await embeds.count(),expected.html,url+' HTML reference count');
        assert.equal(await figures.count(),expected.svg,url+' SVG reference count');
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
        // Measure first-load layout shifts before test-driven scrolling/interaction.
        if(expected.html||expected.svg){
          const layout=await page.evaluate(async()=>{
            await document.fonts.ready;
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            const {supported,entries}=window.__inlineLayout;
            let cls=0,session=0,start=-1,last=-1;
            for(const e of entries){
              if(start<0||e.time-last>1000||e.time-start>5000){start=e.time;session=0;}
              session+=e.value;last=e.time;cls=Math.max(cls,session);
            }
            return {supported,cls:supported?cls:null};
          });
          console.log('INLINE LAYOUT',JSON.stringify({engine,width,route:new URL(url).pathname,...layout}));
        }
        assert.equal(await page.evaluate(()=>scrollY),0);
        assert.ok(!requests.some(url=>/\/content-assets\/.*\.(?:html?|svg)(?:[?#]|$)/i.test(url)),requests.join('\n'));
        const bitmaps=page.locator('.prose img[src*="/content-assets/"]');
        for(const image of await bitmaps.all()){await image.scrollIntoViewIfNeeded();await image.evaluate(el=>el.decode());assert.ok(await image.evaluate(el=>el.naturalWidth>0));}
        for(const host of await embeds.all()){
          const otherState=await embeds.evaluateAll((all,current)=>all.filter(el=>el!==current).map(el=>el.shadowRoot?.querySelector('continuity-box')?.getAttribute('data-state')),await host.elementHandle());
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
              if(await narrow.count()&&await narrow.isEnabled()){await narrow.click();assert.notEqual(await delta.textContent(),before);}
              else if(await widen.count()&&await widen.isEnabled()){await widen.click();assert.notEqual(await delta.textContent(),before);}
              const position=host.locator('[data-view-scale]');
              const oldPosition=await position.textContent();
              const right=host.getByRole('button',{name:'小框右移'});
              const left=host.getByRole('button',{name:'小框左移'});
              if(await right.isEnabled()){await right.click();assert.notEqual(await position.textContent(),oldPosition);}
              else if(await left.isEnabled()){await left.click();assert.notEqual(await position.textContent(),oldPosition);}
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
          assert.deepEqual(await embeds.evaluateAll((all,current)=>all.filter(el=>el!==current).map(el=>el.shadowRoot?.querySelector('continuity-box')?.getAttribute('data-state')),await host.elementHandle()),otherState,'independent experiment state');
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
    console.log('INLINE CONTENT',JSON.stringify({engine,width,htmlCount,svgCount}));
  }
}
