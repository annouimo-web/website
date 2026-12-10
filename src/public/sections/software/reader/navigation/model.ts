import type { Snapshot } from '@annouimo-web/reader';
import type { Semantic, SemanticMap } from './semantic';


// # 语义化文件树
// 从当前固定快照读取根目录 semantic.toml，仅补充真实节点，不生成虚拟路径。
// 有效语义默认启用；更多菜单可切换原始名称，保持当前阅读路径。
// 名称为主行，建设方式为可选次行；末端目录使用独立图标，进入后只显示原始实现。
// 有语义的目录保留职责边界，不因单子目录而压缩；有语义的 agents 不再弱化。
// 缺失、无效或读取失败时回退原始结构；Git 仍按真实文件统计，不增加语义门禁。
export type Node = {
  id: string;
  name: string;
  kind: 'org' | 'repo' | 'dir' | 'file';
  path?: string;
  aliases?: string[];
  children: Node[];
  muted?: boolean;
  aux?: boolean;
  semantic?: Semantic;
};
const auxiliary = /^(\.gitignore|\.gitattributes|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|.*\.lock)$/;

// 根据固定版本的文件路径生成目录树。目录排在文件之前，只有一个子目录时合并显示，
// 保留原路径的别名以便跳转。agents 目录不继续向下合并，配置和锁文件紧凑显示。
export function makeTree(repo: string, snapshot: Snapshot, semantics?: SemanticMap, enabled = true): Node[] {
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

  // 语义仅附着于真实节点，末端目录以下始终保留原始实现名称。
  // 两种视图均保留语义目录边界，切换时不会丢失当前目录路径。
  function decorate(node: Node, insideLeaf = false) {
    const semantic = node.path === undefined ? undefined : semantics?.get(node.path);
    if (enabled && !insideLeaf && semantic) {
      node.semantic = semantic;
      node.muted = false;
      node.aux = false;
    }
    for (const child of node.children) decorate(child, insideLeaf || !!semantic?.leaf);
  }
  decorate(project);

  function compact(node: Node) {
    for (const child of node.children) compact(child);
    const child = node.children[0];
    if (node.kind === 'dir' && !node.muted && node.children.length === 1 && child.kind === 'dir' &&
        !semantics?.has(node.path!) && !semantics?.has(child.path!)) {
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

export const nodeName = (node: Node) => node.semantic?.name ?? node.name;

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
    .map(node => ({ id: node.id, title: nodeName(node), items: node.children }));
}

// 宽屏优先用 220px 的目录列，为正文尽量留出 700px。
// 空间不足时将较早的目录层级合并到 280px 的树中；窄屏打开文件时隐藏导航。
export function layout(width: number, count: number, reading: boolean, full: boolean) {
  if (!count || (reading && (full || width < 700))) return { cut: count, cols: 0, tree: false };
  if (width < 700) return { cut: count - 1, cols: 1, tree: false };
  const available = reading ? width - Math.min(700, Math.max(420, width - 280)) : width;
  if (count * 220 <= available) return { cut: 0, cols: count, tree: false };
  const cols = Math.max(0, Math.min(count - 1, Math.floor((available - 280) / 220)));
  return { cut: count - cols, cols, tree: true };
}
