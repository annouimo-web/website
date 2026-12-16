// rehype-katex deliberately recovers from parse errors. A static publication
// must not silently ship that recovery output.
export default function rehypeStrictMath() {
  return (tree, file) => {
    const diagnostic = file.messages.find(message => message.source === 'rehype-katex');
    if (diagnostic) {
      const reason = diagnostic.cause?.message || diagnostic.reason || diagnostic.message;
      file.fail('KaTeX: ' + reason, {
        place: diagnostic.place,
        cause: diagnostic,
        source: 'strict-math',
        ruleId: 'render-failed',
      });
    }
    function visit(node) {
      if (node.type === 'element' && node.properties?.className?.includes('katex-error')) {
        file.fail('KaTeX generated error output', {
          place: node.position,
          source: 'strict-math',
          ruleId: 'render-failed',
        });
      }
      for (const child of node.children || []) visit(child);
    }
    visit(tree);
  };
}
