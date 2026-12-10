import { parse } from 'smol-toml';
import type { Snapshot } from '@annouimo-web/reader';

export type Semantic = { name?: string; method?: string; leaf?: boolean; kind?: 'dir' | 'file' };
export type SemanticMap = ReadonlyMap<string, Semantic>;
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
function attributes(value: Record<string, unknown>, directory: boolean): Semantic {
  const result: Semantic = { kind: directory ? 'dir' : 'file' };
  for (const key of ['name', 'method'] as const) {
    const text = value[key];
    if (typeof text === 'string' && text.trim()) result[key] = text.trim();
  }
  if (directory && value.leaf === true) result.leaf = true;
  return result;
}

// 接受规范的仓库相对路径；不存在的路径也可登记，但不覆盖实际文件类型。
export function parseSemantic(source: string, snapshot: Pick<Snapshot, 'entries'>): SemanticMap {
  const entries = new Map(snapshot.entries.map(entry => [entry.path, entry.type]));
  const map = new Map<string, Semantic>();
  for (const [directory, value] of Object.entries(parse(source))) {
    const path = directory === '.' ? '' : directory;
    if (!record(value) || (directory !== '.' && (!path || path.split('/').some(part => !part || part === '.' || part === '..' || part.includes('\\') || part.includes('\0'))))) continue;
    if (path && entries.has(path) && entries.get(path) !== 'tree') continue;
    if (path.split('/').some((_, i, parts) => i > 0 && entries.has(parts.slice(0, i).join('/')) && entries.get(parts.slice(0, i).join('/')) !== 'tree')) continue;
    const own = attributes(value, true);
    if (Object.keys(own).length > 1 || (path && !entries.has(path))) map.set(path, own);
    if (!record(value.files)) continue;
    for (const [file, definition] of Object.entries(value.files)) {
      if (!file || file === '.' || file === '..' || /[\/\\\0]/.test(file) || !record(definition)) continue;
      const target = path ? path + '/' + file : file;
      if (entries.has(target) && entries.get(target) !== 'blob') continue;
      const item = attributes(definition, false);
      if (Object.keys(item).length > 1 || !entries.has(target)) map.set(target, item);
    }
  }
  return map;
}

// 仅额外读取一个小型 Git blob；无配置、解析错误或读取失败不影响源码阅读。
// 空配置与读取失败必须区分，否则错误会被解释为语义全部删除。
export async function semanticSnapshot(snapshot: Snapshot): Promise<SemanticMap | undefined> {
  const entry = snapshot.entries.find(item => item.path === 'semantic.toml' && item.type === 'blob');
  if (!entry) return new Map();
  if (!['100644', '100755'].includes(entry.mode)) return;
  try {
    const bytes = await snapshot.readFile('semantic.toml', 256 * 1024);
    return parseSemantic(new TextDecoder('utf-8', { fatal: true }).decode(bytes), snapshot);
  } catch { return undefined; }
}

export async function readSemantic(snapshot: Snapshot): Promise<SemanticMap | undefined> {
  const result=await semanticSnapshot(snapshot);
  return result?.size ? result : undefined;
}

export type SemanticChange={before?:Semantic;after?:Semantic};
export function compareSemantic(before:SemanticMap,after:SemanticMap){
  const result=new Map<string,SemanticChange>();
  for(const path of new Set([...before.keys(),...after.keys()])){
    const a=before.get(path),b=after.get(path);
    if(['name','method','leaf','kind'].some(key=>a?.[key as keyof Semantic]!==b?.[key as keyof Semantic]))
      result.set(path,{before:a,after:b});
  }
  return result;
}
