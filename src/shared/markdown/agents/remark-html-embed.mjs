import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { parse, parseFragment, serialize, serializeOuter } from 'parse5';
import postcss from 'postcss';

const assetRoot = resolve('src/public/assets/content-assets');
const assetPath = /^\/(?:website\/public\/)?content-assets\//;
const origin = 'https://content.invalid';
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
function read(url) {
  const parsed = new URL(url, origin);
  if (parsed.origin !== origin || !assetPath.test(parsed.pathname)) throw Error('Not a local content resource: '+url);
  const path = resolve(assetRoot, decodeURIComponent(parsed.pathname.replace(assetPath,'')));
  if (!path.startsWith(assetRoot+sep)) throw Error('Resource escapes content directory: '+url);
  return readFileSync(path,'utf8');
}
function localURL(value, base) {
  const url = new URL(value, origin+base);
  if (url.origin !== origin || !assetPath.test(url.pathname)) throw Error('Expected a local content resource: '+value);
  // Every referenced resource must exist at build time.
  read(url.pathname);
  return url.pathname+url.search+url.hash;
}
function scopedCSS(source, base) {
  const css=postcss.parse(source);
  css.walkAtRules('import',()=>{throw Error('Use explicit local stylesheet links instead of CSS @import');});
  css.walkRules(rule=>{
    // Simple document-level selectors are mapped to the host. Other selectors
    // keep their ordinary meaning within the shadow root.
    rule.selector=rule.selector.replace(/:root\b/g,':host').replace(/(^|[\s,>+~])(?:html|body)(?=$|[\s,>+~.#:\[])/g,'$1:host');
  });
  css.walkDecls(decl=>{
    decl.value=decl.value.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,(_,q,value)=>{
      if(value.startsWith('#')||value.startsWith('data:'))return 'url('+q+value+q+')';
      return 'url("'+localURL(value.trim(),base)+'")';
    });
  });
  return css.toString();
}
const baseline=readFileSync(resolve('src/shared/design/content/agents/embed.css'),'utf8');
const controls=readFileSync(resolve('src/shared/design/controls/controls.css'),'utf8');
function style(css) {
  if (/<\/style\b/i.test(css)) throw Error('Invalid style content');
  return '<style>'+css+'</style>';
}
function walk(node, visit) {
  visit(node);
  for(const child of node.childNodes || [])walk(child,visit);
  if(node.content)walk(node.content,visit);
}
function prepareTree(node, base) {
  walk(node, child=>{
    if(['script','iframe','object','embed','link','base'].includes(child.tagName)) throw Error('Unsupported nested element: '+child.tagName);
    for(const a of child.attrs || []){
      if(/^on/i.test(a.name))throw Error('Use JavaScript modules instead of inline event handlers');
      if(['src','href','poster'].includes(a.name)&&a.value&&!a.value.startsWith('#')&&!a.value.startsWith('data:')){
        a.value=localURL(a.value,base);
      }
      if(a.name==='srcset')throw Error('srcset is not supported in inline content');
    }
    if(child.tagName==='style'){
      const css=(child.childNodes || []).map(n=>n.value || '').join('');
      child.childNodes=[{nodeName:'#text',value:scopedCSS(css,base),parentNode:child}];
    }
  });
}
function inlineSVG(url,label) {
  const fragment=parseFragment(read(url));
  const elements=fragment.childNodes.filter(n=>n.tagName);
  if(elements.length!==1||elements[0].tagName!=='svg')throw Error('Expected one SVG root');
  const svg=elements[0];
  prepareTree(svg,url);
  if(!attr(svg,'aria-label')&&label)svg.attrs.push({name:'aria-label',value:label});
  if(!attr(svg,'role'))svg.attrs.push({name:'role',value:'img'});
  return '<span class="ann-inline ann-inline-svg" data-inline-kind="svg"><template shadowrootmode="open">'+
    style(':host{display:block;min-width:0}svg{display:block;width:100%;height:auto}')+serializeOuter(svg)+'</template></span>';
}
function inlineHTML(url,label) {
  const doc=parse(read(url));
  const html=doc.childNodes.find(n=>n.tagName==='html');
  const head=html?.childNodes.find(n=>n.tagName==='head');
  const body=html?.childNodes.find(n=>n.tagName==='body');
  if(!head||!body||body.attrs?.length)throw Error('Expected a standalone HTML document with a plain body');
  const css=[scopedCSS(baseline,url),scopedCSS(controls,url)];
  for(const child of head.childNodes){
    if(child.tagName==='link'&&attr(child,'rel')==='stylesheet'){
      const href=localURL(attr(child,'href'),url);
      css.push(scopedCSS(read(href),href));
    }else if(child.tagName==='style'){
      css.push(scopedCSS(child.childNodes.map(n=>n.value||'').join(''),url));
    }else if(child.tagName&&!['meta','title'].includes(child.tagName)){
      throw Error('Unsupported head element: '+child.tagName);
    }
  }
  const scripts=[];
  body.childNodes=body.childNodes.filter(child=>{
    if(child.tagName!=='script')return true;
    if(attr(child,'type')!=='module'||!attr(child,'src')||child.childNodes?.some(n=>n.value?.trim()))throw Error('Use external JavaScript modules at the end of the body');
    scripts.push(localURL(attr(child,'src'),url));
    return false;
  });
  prepareTree(body,url);
  return '<span class="ann-inline ann-inline-html" data-inline-kind="html" role="group" aria-label="'+escape(label||'交互式演示')+'"><template shadowrootmode="open">'+
    style(css.join('\n')+'\n:host{display:block;min-width:0}')+serialize(body)+'</template>'+
    scripts.map(src=>'<script type="module" src="'+escape(src)+'"></script>').join('')+'</span>';
}
export default function remarkHtmlEmbed(){
  return (tree,file)=>{
    function visit(node){
      if(node.type==='image'&&assetPath.test(node.url)){
        const path=new URL(node.url,origin).pathname;
        if(/\.(?:html?|svg)$/i.test(path)){
          try{
            node.value=/\.svg$/i.test(path)?inlineSVG(node.url,node.alt):inlineHTML(node.url,node.alt);
          }catch(error){
            file.fail('Content embed '+node.url+': '+error.message,node.position);
          }
          node.type='html';delete node.url;delete node.alt;delete node.title;return;
        }
      }
      for(const child of node.children||[])visit(child);
    }
    visit(tree);
  };
}
