import type { Snapshot } from '@annouimo-web/reader';

/** 目录节点：压缩目录保留别名，因此任意原路径仍可定位。 */
export type Node = {
  id: string;
  name: string;
  kind: 'org' | 'repo' | 'dir' | 'file';
  path?: string;
  aliases?: string[];
  children: Node[];
  muted?: boolean;
  aux?: boolean;
};
// 配置和锁文件仍可阅读，只在导航中紧凑呈现。
const auxiliary = /^(\.gitignore|\.gitattributes|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|.*\.lock)$/;

/** 将固定快照投影为导航树：目录优先；agents 弱化且不自动穿透。 */
export function makeTree(repo: string, snapshot: Snapshot): Node[] {
  const [owner, name] = repo.split('/');
  const project: Node = { id: repo, name, kind: 'repo', path: '', children: [] };
  const index = new Map<string, Node>([['', project]]);
  for (const entry of snapshot.entries) {
    const name = entry.path.split('/').at(-1)!;
    const directory = entry.type === 'tree';
    index.set(entry.path, {
      id: repo + '/' + entry.path, name, kind: directory ? 'dir' : 'file', path: entry.path,
      children: [], muted: directory && name === 'agents', aux: entry.type === 'blob' && auxiliary.test(name),
    });
  }
  for (const [path, node] of index) {
    if (!path) continue;
    index.get(path.slice(0, Math.max(0, path.lastIndexOf('/'))))?.children.push(node);
  }

  // A compressed directory can still be reached through any path it represents.
  function compact(node: Node) {
    for (const child of node.children) compact(child);
    const child = node.children[0];
    if (node.kind === 'dir' && !node.muted && node.children.length === 1 && child.kind === 'dir') {
      node.aliases = [node.id, ...(child.aliases ?? [])];
      node.name += '/' + child.name;
      node.id = child.id;
      node.path = child.path;
      node.muted = child.muted;
      node.children = child.children;
    }
    node.children.sort((a, b) =>
      Number(a.kind === 'file') - Number(b.kind === 'file') ||
      Number(!!a.muted) - Number(!!b.muted) ||
      a.name.localeCompare(b.name));
  }

  compact(project);
  return [{ id: owner, name: owner, kind: 'org', children: [project] }];
}

export function findPath(roots: Node[], id: string): Node[] {
  for (const node of roots) {
    if (node.id === id || node.aliases?.includes(id)) return [node];
    const rest = findPath(node.children, id);
    if (rest.length) return [node, ...rest];
  }
  return [];
}

export function getLevels(path: Node[]) {
  return path.filter(node => node.kind === 'repo' || node.kind === 'dir')
    .map(node => ({ id: node.id, title: node.name, items: node.children }));
}

/** 窄屏阅读独占空间；宽屏优先保留逐级目录列，空间不足才压缩为树。
 * 220px 为目录列宽、280px 为压缩树宽、700px 为阅读目标宽度。 */
export function layout(width: number, count: number, reading: boolean, full: boolean) {
  if (!count || (reading && (full || width < 700))) return { cut: count, cols: 0, tree: false };
  if (width < 700) return { cut: count - 1, cols: 1, tree: false };
  const available = reading ? width - Math.min(700, Math.max(420, width - 280)) : width;
  if (count * 220 <= available) return { cut: 0, cols: count, tree: false };
  const cols = Math.max(0, Math.min(count - 1, Math.floor((available - 280) / 220)));
  return { cut: count - cols, cols, tree: true };
}
