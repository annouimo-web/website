// Only image syntax pointing to a local published content HTML asset is an embed.
export default function remarkHtmlEmbed() {
  function visit(node) {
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
