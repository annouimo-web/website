import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { VFile } from 'vfile';
import remarkHtmlEmbed from './remark-html-embed.mjs';

const root=resolve('src/public/assets/content-assets');
mkdirSync(root,{recursive:true});
const fixture=mkdtempSync(root+'/inline-test-');
const prefix='/website/public/content-assets/'+basename(fixture)+'/';
function put(name,content){writeFileSync(resolve(fixture,name),content);}
function convert(...names){
  const file=new VFile({path:'article.md'});
  const tree={type:'root',children:names.map(name=>({type:'image',url:prefix+name,alt:'example < label',position:{start:{line:3,column:1},end:{line:3,column:20}}}))};
  remarkHtmlEmbed()(tree,file);
  return tree.children;
}
test('inline local content: resources, repeated instances and fatal errors',()=>{
  try{
    put('demo.html','<!doctype html><html><head><link rel="stylesheet" href="demo.css"></head><body><demo-box><svg viewBox="0 0 10 10"></svg></demo-box><script type="module" src="demo.mjs"></script></body></html>');
    put('demo.css',':root{color:var(--ann-text)}body{background:transparent}');
    put('demo.mjs','customElements.define("demo-box",class extends HTMLElement{});');
    put('figure.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>:root{--curve:red}</style><defs><marker id="arrow"/></defs><path marker-end="url(#arrow)" d="M0 0L10 10"/></svg>');
    const [a,b,c,d]=convert('demo.html','demo.html','figure.svg','figure.svg');
    assert.equal(a.value,b.value);assert.equal(c.value,d.value);
    for(const node of [a,b,c,d]){
      assert.equal(node.type,'html');
      assert.match(node.value,/shadowrootmode="open"/);
      assert.doesNotMatch(node.value,/<iframe/);
    }
    assert.match(a.value,/:host\{color:var\(--ann-text\)\}/);
    assert.ok(a.value.includes('src="'+prefix+'demo.mjs"'));
    assert.match(a.value,/aria-label="example &lt; label"/);
    assert.match(c.value,/id="arrow"/);assert.match(c.value,/url\(#arrow\)/);
    assert.throws(()=>convert('missing.html'),/Content embed.*missing.html/);
    put('bad.html','<html><head><link rel="stylesheet" href="https://example.invalid/a.css"></head><body></body></html>');
    assert.throws(()=>convert('bad.html'),/Expected a local content resource/);
    put('bad.html','<html><head></head><body><script type="module" src="missing.mjs"></script></body></html>');
    assert.throws(()=>convert('bad.html'),/missing.mjs/);
    put('bad.html','<html><head></head><body><button onclick="alert(1)">Bad</button></body></html>');
    assert.throws(()=>convert('bad.html'),/inline event handlers/);
    assert.throws(()=>convert('%2e%2e%2f%2e%2e%2foutside.svg'),/escapes content directory/);
  }finally{rmSync(fixture,{recursive:true,force:true});}
});
