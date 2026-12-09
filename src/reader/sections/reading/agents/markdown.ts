import type MarkdownIt from 'markdown-it';

/** Markdown 图片只生成占位元素，浏览器不直接请求原始 src。 */
export function deferImages(markdown: MarkdownIt) {
  markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
    const token = tokens[index];
    const path = String(token.attrGet('src') ?? '');
    const alt = renderer.renderInlineAsText(token.children ?? [], options, env);
    return '<img data-resource="' + markdown.utils.escapeHtml(path) + '" alt="' + markdown.utils.escapeHtml(alt) + '">';
  };
}
