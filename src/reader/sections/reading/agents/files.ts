import type { Snapshot, FileChange } from '@annouimo-web/reader';

export const extension = (path: string) => path.split('/').at(-1)?.split('.').at(-1)?.toLowerCase() ?? '';

export function githubUrl(snapshot: Snapshot, path = '', tree = false) {
  return 'https://github.com/' + snapshot.repository + '/' + (tree || !path ? 'tree' : 'blob') + '/' +
    snapshot.commit + (path ? '/' + path.split('/').map(encodeURIComponent).join('/') : '');
}

export function readText(bytes: Uint8Array) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (text.includes('\0')) throw new Error('无法将此文件显示为文本');
  return text;
}

export type Comparison={baseline:Snapshot;change:FileChange};
export type ReadContent=
 | {kind:'diff';before:string;after:string}
 | {kind:'image';bytes:Uint8Array;mime:string}
 | {kind:'markdown'|'text';text:string};

/** 读取两个版本的文本；新增、删除时缺失的一端视为空。 */
export async function readTextDifference(snapshot: Snapshot, path: string, comparison: Comparison, maxBytes: number): Promise<ReadContent> {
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
