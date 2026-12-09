import type { Snapshot } from '@annouimo-web/reader';
import MarkdownIt from 'markdown-it';
import { katex } from '@mdit/plugin-katex';
import { diffLines } from 'diff';
import { highlightText } from './highlight';
import { deferImages } from './agents/markdown';
import { extension, readText, readTextDifference, type Comparison, type ReadContent } from './agents/files';

export { extension, githubUrl } from './agents/files';
export type { Comparison, ReadContent } from './agents/files';

// Reader 在浏览器端使用 Markdown-it + KaTeX，未复用 shared 的 Astro/remark/rehype 构建期处理链。
// 因此尚无 shared 的 callout 转换和表格滚动包装；两套处理链是否有必要仍待评估。
// 禁用原始 HTML 和 KaTeX 的可信命令，限制不可信仓库内容。
export const markdown = new MarkdownIt({ html: false, highlight: highlightText })
  .use(katex, { trust: false, throwOnError: false, strict: 'ignore', maxExpand: 500, maxSize: 20 });

// 不直接加载 Markdown 中的外部图片；仓库图片由固定快照提供，
// 接近可见区域（提前 150px）才读取，SVG 也作为图片而非内联 HTML。
deferImages(markdown);
export const imageLoadMargin = '150px';

// 文本与差异分别限制在 512 KiB、256 KiB；图片沿用 Core 的 5 MiB 上限。
const textLimit = 512 * 1024;
const diffLimit = 256 * 1024;

// 只预览 Markdown 与常见图片；HTML 等文件只读源码，PDF 不内置阅读器。
export const imageTypes: Record<string, string> = {
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon',
};
const markdownPath = (path: string) => ['md', 'markdown'].includes(extension(path));

export function fileKind(path: string) {
  if (imageTypes[extension(path)]) return 'image';
  if (markdownPath(path)) return 'markdown';
  return 'text';
}

// 比较只计算文本的行差异，耗时超过 250ms 时交给错误提示，不引入完整 Diff 编辑器。
export function compareLines(before: string, after: string) {
  const parts = diffLines(before, after, { timeout: 250 });
  if (!parts) throw new Error('差异过大');
  return parts;
}

// 差异只读两端的普通文件，缺失的一端按空文本处理；其他正文须为 UTF-8 文本。
export async function readContent(
  snapshot: Snapshot, path: string, source: boolean, comparison?: Comparison,
): Promise<ReadContent> {
  if (comparison) return readTextDifference(snapshot, path, comparison, diffLimit);

  const kind = fileKind(path);
  if (extension(path) === 'pdf') throw new Error('此文件类型请在 GitHub 阅读');
  const bytes = await snapshot.readFile(path, kind === 'image' ? undefined : textLimit);
  if (kind === 'image') return { kind, bytes, mime: imageTypes[extension(path)] };
  return { kind: kind === 'markdown' && !source ? 'markdown' : 'text', text: readText(bytes) };
}
