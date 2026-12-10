import type { Snapshot } from '@annouimo-web/reader';
import type { Semantic, SemanticMap } from './semantic';


// # 语义化文件树
//
// 我们希望通过语义信息了解工程，而不必直接面对大量源码文件。
// 因此，用当前阅读版本的 semantic.toml 补充真实文件树的职责与建设方式。
//
// 语义信息也可以用于规划：先登记文件或目录，确认职责，再落实源码。
// 尚不存在的路径在语义模式中可见，但必须与真实文件区别开来。
// 不存在也可能是删除后忘记清理记录，所以只说明路径不存在，不判断开发状态。
// 原始模式不展示这些路径，Git 仍然只统计实际变更。
//
// 有独立语义的目录不被压缩，有语义的 agents 不再弱化。
// 末端目录表示无需继续细分工程职责，进入后仍可阅读原始实现。
// 无有效语义时回退原始结构；切换模式尽量保留阅读位置。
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
  missing?: boolean;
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
  // 先保留实际路径，再补入登记的未来路径及必要的上级目录。
  if (enabled && semantics) {
    function ensure(path: string, kind: 'dir' | 'file'): boolean {
      if (!path) return true;
      const existing = index.get(path);
      if (existing) return existing.kind === kind;
      const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
      if (semantics?.get(parent)?.leaf || !ensure(parent, 'dir')) return false;
      index.set(path, { id: repo + '/' + path, path, name: path.split('/').at(-1)!,
        kind, children: [], missing: true });
      return true;
    }
    // 优先建立目录，避免计划文件与计划目录相互冲突。
    for (const [path, semantic] of semantics) if (semantic.kind === 'dir') ensure(path, 'dir');
    for (const [path, semantic] of semantics) if (semantic.kind === 'file') ensure(path, 'file');
  }
  for (const [path, node] of index) {
    if (!path) continue;
    index.get(path.slice(0, Math.max(0, path.lastIndexOf('/'))))?.children.push(node);
  }

  // 末端目录以下只保留真实实现，不展示规划节点。
  // 两种视图均保留语义目录边界，切换时不会丢失当前目录路径。
  function decorate(node: Node, insideLeaf = false) {
    const semantic = node.path === undefined ? undefined : semantics?.get(node.path);
    if (enabled && !insideLeaf && semantic) {
      node.semantic = semantic;
      node.muted = false;
      node.aux = false;
    }
    const raw = insideLeaf || !!semantic?.leaf;
    if (raw) node.children = node.children.filter(child => !child.missing);
    for (const child of node.children) decorate(child, raw);
  }
  decorate(project);

  function compact(node: Node) {
    for (const child of node.children) compact(child);
    const child = node.children[0];
    if (node.kind === 'dir' && !node.muted && !node.missing && !child?.missing && node.children.length === 1 && child.kind === 'dir' &&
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
