// 文件读取与差异计算：依赖 Core 的固定版本快照和 diff 库，不另建缓存或差异算法。
import type { Snapshot, FileChange } from '@annouimo-web/reader';
import { diffLines } from 'diff';

// 文本与差异分别限制在 512 KiB、256 KiB；图片沿用 Core 的 5 MiB 上限。
const textLimit = 512 * 1024;
const diffLimit = 256 * 1024;

// 文件支持范围：仅 Markdown 和下列图片格式可以预览；PDF 转交 GitHub，
// 其余文件（包括 HTML）尝试按 UTF-8 源码阅读，不执行文件内容。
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

// 基本文件工具：扩展名取文件名的末段并转小写；
// GitHub 链接指向固定提交，路径逐段编码；文本必须能严格解码为 UTF-8，且不含 NUL。
export const extension = (path: string) => path.split('/').at(-1)?.split('.').at(-1)?.toLowerCase() ?? '';

export function githubUrl(snapshot: Snapshot, path = '', tree = false) {
  return 'https://github.com/' + snapshot.repository + '/' + (tree || !path ? 'tree' : 'blob') + '/' +
    snapshot.commit + (path ? '/' + path.split('/').map(encodeURIComponent).join('/') : '');
}

function readText(bytes: Uint8Array) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (text.includes('\0')) throw new Error('无法将此文件显示为文本');
  return text;
}

// 读取接口：比较对象指定基准快照及文件变化；返回内容区分差异、图片和正文。
export type Comparison = { baseline: Snapshot; change: FileChange };
export type ReadContent =
 | {kind:'diff';before:string;after:string}
 | {kind:'image';bytes:Uint8Array;mime:string}
 | {kind:'markdown'|'text';text:string};

// 正文读取：比较模式优先；普通阅读时按文件类型限制读取大小，
// Markdown 默认渲染，可切换为源码；图片直接返回字节与 MIME 类型。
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

// 并行读取基准与当前版本，仅支持普通文件；新增或删除时缺失的一端视为空文本。
async function readTextDifference(snapshot: Snapshot, path: string, comparison: Comparison, maxBytes: number): Promise<ReadContent> {
  const read = async (version: Snapshot, type?: string) => {
    if (!type) return '';
    if (type !== 'blob') throw new Error('对象类型不支持文本差异');
    return readText(await version.readFile(path, maxBytes));
  };
  const [before, after] = await Promise.all([
    read(comparison.baseline, comparison.change.before?.type),
    read(snapshot, comparison.change.after?.type),
  ]);
  return { kind: 'diff', before, after };
}

// 使用 diff 库计算行差异，设置 250 ms 超时；超时则报告差异过大，不引入完整 Diff 编辑器。
export function compareLines(before: string, after: string) {
  const parts = diffLines(before, after, { timeout: 250 });
  if (!parts) throw new Error('差异过大');
  return parts;
}
