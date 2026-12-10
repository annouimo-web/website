import { parse } from 'smol-toml';
import type { Snapshot } from '@annouimo-web/reader';

export type Semantic = { name?: string; method?: string; leaf?: boolean };
export type SemanticMap = ReadonlyMap<string, Semantic>;
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
function attributes(value: Record<string, unknown>, directory: boolean): Semantic {
  const result: Semantic = {};
  for (const key of ['name', 'method'] as const) {
    const text = value[key];
    if (typeof text === 'string' && text.trim()) result[key] = text.trim();
  }
  if (directory && value.leaf === true) result.leaf = true;
  return result;
}

// 只接受当前快照中实际存在的目录和直接文件；不解释路径表达式。
export function parseSemantic(source: string, snapshot: Pick<Snapshot, 'entries'>): SemanticMap {
  const entries = new Map(snapshot.entries.map(entry => [entry.path, entry.type]));
  const map = new Map<string, Semantic>();
  for (const [directory, value] of Object.entries(parse(source))) {
    const path = directory === '.' ? '' : directory;
    if ((directory !== '.' && entries.get(path) !== 'tree') || !record(value)) continue;
    const own = attributes(value, true);
    if (Object.keys(own).length) map.set(path, own);
    if (!record(value.files)) continue;
    for (const [file, definition] of Object.entries(value.files)) {
      if (!file || file.includes('/') || !record(definition)) continue;
      const target = path ? path + '/' + file : file;
      if (entries.get(target) !== 'blob') continue;
      const item = attributes(definition, false);
      if (Object.keys(item).length) map.set(target, item);
    }
  }
  return map;
}

// 仅额外读取一个小型 Git blob；无配置、解析错误或读取失败不影响源码阅读。
export async function readSemantic(snapshot: Snapshot): Promise<SemanticMap | undefined> {
  const entry = snapshot.entries.find(item => item.path === 'semantic.toml' && item.type === 'blob');
  if (!entry || !['100644', '100755'].includes(entry.mode)) return;
  try {
    const bytes = await snapshot.readFile('semantic.toml', 256 * 1024);
    const result = parseSemantic(new TextDecoder('utf-8', { fatal: true }).decode(bytes), snapshot);
    return result.size ? result : undefined;
  } catch { return undefined; }
}
