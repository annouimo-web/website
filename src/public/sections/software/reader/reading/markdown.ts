// 浏览器中使用 Markdown-it 和 KaTeX，不沿用公开站的构建期 Markdown 处理流程。
// 因此目前没有公开站的 callout 转换和表格滚动包装。
// 不允许原始 HTML 或 KaTeX 可信命令；公式错误不抛出异常，宏展开最多 500 次、尺寸最多 20 em。
import type MarkdownIt from 'markdown-it';
import { createRuntimeMarkdown } from '../../../../../shared/markdown/runtime';
import { katex } from '@mdit/plugin-katex';

export const markdown = createRuntimeMarkdown()
  .use(katex, { trust: false, throwOnError: false, strict: 'ignore', maxExpand: 500, maxSize: 20 });

// 图片先生成不带 src 的占位元素，避免浏览器向外部图片服务器发请求。
// 等图片距离可见区域不到 150px 时，再由 FileView 从当前版本读取。
function deferImages(markdown: MarkdownIt) {
  markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
    const token = tokens[index];
    const path = String(token.attrGet('src') ?? '');
    const alt = renderer.renderInlineAsText(token.children ?? [], options, env);
    return '<img data-resource="' + markdown.utils.escapeHtml(path) + '" alt="' + markdown.utils.escapeHtml(alt) + '">';
  };
}
deferImages(markdown);

export const imageLoadMargin = '150px';
