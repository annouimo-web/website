// 只转换 Markdown 文本节点，保留外层加粗、列表、标题等语义。
// 不读取业务数据；作品名称及经历由管理端之后按 ID 填充。
export default function remarkWorkReference() {
  function splitText(node) {
    const pattern = /\{\{work:([A-Za-z0-9][A-Za-z0-9_-]*)\}\}/g;
    const children = [];
    let offset = 0;
    for (const match of node.value.matchAll(pattern)) {
      if (match.index > offset) {
        children.push({ type: 'text', value: node.value.slice(offset, match.index) });
      }
      children.push({
        type: 'workReference',
        children: [],
        data: {
          hName: 'span',
          hProperties: { 'data-work-id': match[1] },
        },
      });
      offset = match.index + match[0].length;
    }
    if (!children.length) return [node];
    if (offset < node.value.length) children.push({ type: 'text', value: node.value.slice(offset) });
    return children;
  }

  function visit(node) {
    if (!Array.isArray(node.children)) return;
    node.children = node.children.flatMap(child => {
      if (child.type === 'text') return splitText(child);
      visit(child);
      return [child];
    });
  }

  return visit;
}
