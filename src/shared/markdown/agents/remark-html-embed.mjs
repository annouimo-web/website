import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

// Prototype only: exactly one interactive experiment and one SVG.
// Keep the rest of the published articles as controls.
const assets = resolve('src/public/assets/content-assets');
const htmlSample = 'notes/learning/uniform-continuity/assets/square.html';
const svgSample = 'notes/learning/maxwell-equations/assets/field.svg';
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function read(relative) { return readFileSync(resolve(assets, relative), 'utf8'); }
function inlineSample(node) {
  const path = node.url.replace(/^\/(?:website\/public\/)?content-assets\//, '');
  if (path !== htmlSample && path !== svgSample) return null;
  const label = escape(node.alt || '交互式演示');
  if (path === svgSample) {
    const svg = read(path).replace(/:root\b/g, ':host');
    return '<span data-inline-experiment="svg" style="display:block;max-width:100%"><template shadowrootmode="open"><style>:host{display:block}svg{display:block;width:100%;height:auto}</style>' + svg + '</template></span>';
  }
  const html = read(path);
  const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1];
  if (!body) throw Error('Experimental HTML has no body: ' + path);
  const module = body.match(/<script type="module" src="([^"]+)"><\/script>/);
  if (!module) throw Error('Experimental HTML has no expected module');
  const relative = dirname(path);
  const css = ['base.css','continuity.css'].map(name => read(relative+'/'+name))
    .join('\n').replace(/:root\b/g,':host').replace(/\bbody\s*\{/g,':host{');
  const url = node.url.slice(0,node.url.lastIndexOf('/')+1)+module[1];
  // Module script is in the light DOM; the custom element upgrades inside the shadow root.
  return '<span data-inline-experiment="html" role="group" aria-label="'+label+'" style="display:block;max-width:100%"><template shadowrootmode="open"><style>'+css+'\n:host{display:block;min-width:0}.main-plot{height:250px}</style>'+body.replace(module[0],'')+'</template><script type="module" src="'+escape(url)+'"></script></span>';
}

// Only image syntax pointing to a local published content HTML asset is an embed.
export default function remarkHtmlEmbed() {
  function visit(node) {
    if (node.type === 'image') {
      const inline = inlineSample(node);
      if (inline) {
        node.type = 'html'; node.value = inline;
        delete node.url; delete node.alt; delete node.title;
        return;
      }
    }
    if (node.type === 'image' && /^\/(?:website\/public\/)?content-assets\/[^?#]+\.html?(?:[?#].*)?$/i.test(node.url)) {
      node.type = 'html';
      const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
      node.value = '<iframe class="ann-embed" src="' + escape(node.url) + '" title="' + escape(node.alt || '交互式演示') + '" loading="lazy"></iframe>';
      delete node.url; delete node.alt; delete node.title;
    }
    for (const child of node.children || []) visit(child);
  }
  return visit;
}
