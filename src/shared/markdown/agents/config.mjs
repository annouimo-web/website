import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkCallouts from './remark-callouts.mjs';

function rehypeTableScroll() {
  function visit(node) {
    if (!Array.isArray(node.children)) return;
    node.children = node.children.map(child => {
      visit(child);
      if (child.type !== 'element' || child.tagName !== 'table') return child;
      return {
        type: 'element',
        tagName: 'div',
        properties: { className: ['table-scroll'], tabIndex: 0, role: 'region', ariaLabel: '表格' },
        children: [child],
      };
    });
  }
  return visit;
}

export default {
  processor: unified({
    remarkPlugins: [remarkMath, remarkCallouts],
    rehypePlugins: [rehypeKatex, rehypeTableScroll],
  }),
  syntaxHighlight: 'shiki',
  shikiConfig: {
    themes: { light: 'github-light', dark: 'github-dark' },
    defaultColor: false,
  },
};
