// 使用 Core 的固定快照，避免混用不同提交的内容，也不另建缓存。
import type { Snapshot, FileChange } from '@annouimo-web/reader';
import { diffLines } from 'diff';

const textLimit = 512 * 1024;
const diffLimit = 256 * 1024;

export type Comparison = { baseline: Snapshot; change: FileChange };
export type ReadContent =
 | {kind:'diff';before:string;after:string}
 | {kind:'image';bytes:Uint8Array;mime:string}
 | {kind:'markdown'|'text';text:string};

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

// 支持 Markdown 和下列图片格式的预览；PDF 到 GitHub 阅读。
// 其余文件（包括 HTML）都尝试按 UTF-8 文本显示，不执行其中的内容。
// 无法解码或含有 NUL 字符的文件不作为文本阅读；GitHub 链接始终指向固定提交。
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

// 比较时并行读取两个版本的普通文件，每个版本最多 256 KiB。
// 新增或删除文件时，缺失的一端按空文本处理。
// 用 diff 库计算行差异，超过 250 ms 就报告差异过大。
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

export function compareLines(before: string, after: string) {
  const parts = diffLines(before, after, { timeout: 250 });
  if (!parts) throw new Error('差异过大');
  return parts;
}

export type LineCounts={added:number;removed:number};
export async function countChangedLines(snapshot:Snapshot,baseline:Snapshot,change:FileChange):Promise<LineCounts|undefined>{
  // 二进制、非普通文件和过大文件不提供不可靠的行数。
  if(fileKind(change.path)==='image'||extension(change.path)==='pdf'||[change.before,change.after].some(e=>e&&(e.type!=='blob'||!['100644','100755'].includes(e.mode)||(e.size??Infinity)>diffLimit)))return;
  try{
    const result=await readTextDifference(snapshot,change.path,{baseline,change},diffLimit);
    if(result.kind!=='diff')return;
    const counts={added:0,removed:0};
    for(const part of compareLines(result.before,result.after)){
      const count=part.value.match(/[^\n]*\n|[^\n]+$/g)?.length??0;
      if(part.added)counts.added+=count;if(part.removed)counts.removed+=count;
    }
    return counts;
  }catch{return undefined;}
}
