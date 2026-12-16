// 将 Shiki 明暗主题配置抽至 shared 的公共高亮模块，
// Astro 构建期与陈列室运行时共用配置，不统一两者的高亮调用流程。

import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeStrictMath from './rehype-strict-math.mjs';
import remarkCallouts from './remark-callouts.mjs';
import remarkHtmlEmbed from './remark-html-embed.mjs';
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
      remarkPlugins: [remarkMath, remarkCallouts, remarkHtmlEmbed, ...remarkPlugins],
      rehypePlugins: [rehypeKatex, rehypeStrictMath, rehypeTableScroll],
    }),
    syntaxHighlight: 'shiki',
    shikiConfig: {
      themes: codeThemes,
      defaultColor: false,
    },
  };
}

