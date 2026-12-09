// 浏览器运行时使用 Markdown-it + KaTeX 与现有代码高亮模块。
// 没有复用 shared 的 Astro/remark/rehype 构建期处理链，因此目前不具备
// shared 的 callout 转换和表格滚动包装；两套处理链是否必要仍待评估。
import MarkdownIt from 'markdown-it';
import { katex } from '@mdit/plugin-katex';
import { highlightText } from './highlight';

// 不可信正文禁止原始 HTML 和 KaTeX 可信命令；数学公式错误不抛出，
// 忽略严格模式警告，并限制宏展开次数（500）和尺寸（20 em）。
export const markdown = new MarkdownIt({ html: false, highlight: highlightText })
  .use(katex, { trust: false, throwOnError: false, strict: 'ignore', maxExpand: 500, maxSize: 20 });

// Markdown 图片仅生成占位元素，转义路径和替代文本，不设置 src；
// 后续由阅读视图从当前快照按需读取，不向外部图片服务器发起请求。
function deferImages(markdown: MarkdownIt) {
  markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
    const token = tokens[index];
    const path = String(token.attrGet('src') ?? '');
    const alt = renderer.renderInlineAsText(token.children ?? [], options, env);
    return '<img data-resource="' + markdown.utils.escapeHtml(path) + '" alt="' + markdown.utils.escapeHtml(alt) + '">';
  };
}
deferImages(markdown);

// 阅读视图在图片接近可见区域（提前 150px）时启动读取。
export const imageLoadMargin = '150px';
