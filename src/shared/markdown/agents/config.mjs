import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import remarkCallouts from './remark-callouts.mjs';
import { codeThemes } from '../../highlight/themes.mjs';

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

// 业务扩展由构建入口传入；公共模块不依赖具体栏目。
export default function createMarkdownConfig({ remarkPlugins = [] } = {}) {
  return {
    processor: unified({
      remarkPlugins: [remarkMath, remarkCallouts, ...remarkPlugins],
      rehypePlugins: [rehypeKatex, rehypeTableScroll],
    }),
    // 构建期仍由 Astro 执行高亮，只与 Reader 共享主题配置。
    syntaxHighlight: 'shiki',
    shikiConfig: {
      themes: codeThemes,
      defaultColor: false,
    },
  };
}

