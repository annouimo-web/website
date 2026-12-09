import type { FileChange, Snapshot } from '@annouimo-web/reader';

// 上限按实际阅读类型区分。图片使用 Core 的硬上限，文本和 Diff 进一步收紧。
const textLimit=512*1024;
const diffLimit=256*1024;
export const imageTypes: Record<string, string> = {
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon',
};
export const extension = (path: string) => path.split('/').at(-1)?.split('.').at(-1)?.toLowerCase() ?? '';
const markdownPath = (path: string) => ['md', 'markdown'].includes(extension(path));

export function githubUrl(snapshot: Snapshot, path = '', tree = false) {
  return 'https://github.com/' + snapshot.repository + '/' + (tree || !path ? 'tree' : 'blob') + '/' +
    snapshot.commit + (path ? '/' + path.split('/').map(encodeURIComponent).join('/') : '');
}

export function fileKind(path: string) {
  return imageTypes[extension(path)] ? 'image' : markdownPath(path) ? 'markdown' : 'text';
}


export type Comparison={baseline:Snapshot;change:FileChange};
export type ReadContent=
 | {kind:'diff';before:string;after:string}
 | {kind:'image';bytes:Uint8Array;mime:string}
 | {kind:'markdown'|'text';text:string};

function readText(bytes: Uint8Array) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (text.includes('\0')) throw new Error('无法将此文件显示为文本');
  return text;
}


/** 正文阅读规则：差异只读两端固定快照，删除/新增的缺失一端视为空；
 * Markdown 默认预览，HTML 和其他文本仅显示源码，PDF 交给 GitHub。
 * 资源与相对链接必须保持在同一快照，具体安全渲染由 agents 实现。 */
export async function readContent(snapshot:Snapshot,path:string,source:boolean,comparison?:Comparison):Promise<ReadContent>{
  if(comparison){
    const read=async(version:Snapshot,type?:string)=>{
      if(!type)return '';
      if(type!=='blob')throw new Error('对象类型不支持文本差异');
      return readText(await version.readFile(path,diffLimit));
    };
    const [before,after]=await Promise.all([
      read(comparison.baseline,comparison.change.before?.type),read(snapshot,comparison.change.after?.type),
    ]);
    return {kind:'diff',before,after};
  }
  const kind=fileKind(path);
  if(extension(path)==='pdf')throw new Error('此文件类型请在 GitHub 阅读');
  const bytes=await snapshot.readFile(path,kind==='image'?undefined:textLimit);
  if(kind==='image')return {kind,bytes,mime:imageTypes[extension(path)]};
  return {kind:kind==='markdown'&&!source?'markdown':'text',text:readText(bytes)};
}
