import { referenceText } from './reference-text.mjs';

// 仅改写管理端 Markdown 的文本节点，保留加粗、列表与标题。
export default function remarkWorkReference() {
  return function transform(tree, file) {
    const source = String(file.value ?? '');
    function visit(node) {
      if (!Array.isArray(node.children)) return;
      node.children = node.children.flatMap(child => {
        if (child.type === 'text') return referenceText(source, child).map(piece => 'id' in piece ? {
          type: 'workReference',
          children: [],
          data: { hName: 'span', hProperties: { 'data-work-id': piece.id } },
        } : { type: 'text', value: piece.text });
        visit(child);
        return [child];
      });
    }
    visit(tree);
  };
}
