import type { Snapshot } from '@annouimo-web/reader';
import type { Semantic, SemanticMap } from './semantic';
import { classify } from './classification';


// 语义允许先登记计划路径，以便在开发前讨论工程结构。
// 缺失路径也可能来自过时记录，因此不判断开发状态。
// 末端目录表示无需进一步细分职责，并不隐藏真实源码。
export type Node = {
  id: string;
  name: string;
  kind: 'org' | 'repo' | 'dir' | 'file';
  path?: string;
  aliases?: string[];
  children: Node[];
  aux?: boolean;
  priority?: number;
  semanticOrder?: number;
  semantic?: Semantic;
  missing?: boolean;
};

// 根据固定版本的文件路径生成目录树。目录排在文件之前，只有一个子目录时合并显示，
// 保留原路径的别名以便跳转。外围目录不继续向下合并，语义登记覆盖默认紧凑分类。
export function makeTree(repo: string, snapshot: Snapshot, semantics?: SemanticMap, enabled = true): Node[] {
  const [owner, name] = repo.split('/');
  const order=new Map([...semantics?.keys()??[]].map((path,i)=>[path,i]));
  const project: Node = { id: repo, name, kind: 'repo', path: '', children: [] };
  const index = new Map<string, Node>([['', project]]);
  for (const entry of snapshot.entries) {
    const name = entry.path.split('/').at(-1)!;
    const directory = entry.type === 'tree';
    const category=classify(name,directory);
    index.set(entry.path, {
      id: repo + '/' + entry.path, name, kind: directory ? 'dir' : 'file', path: entry.path,
      children: [], aux: category.compact, priority:category.priority,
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
      node.aux = false;
      node.semanticOrder=order.get(node.path!);
    }
    const raw = insideLeaf || !!semantic?.leaf;
    if (raw) node.children = node.children.filter(child => !child.missing);
    for (const child of node.children) decorate(child, raw);
  }
  decorate(project);

  function compact(node: Node) {
    for (const child of node.children) compact(child);
    const child = node.children[0];
    if (node.kind === 'dir' && !node.aux && !node.missing && !child?.missing && node.children.length === 1 && child.kind === 'dir' &&
        !semantics?.has(node.path!) && !semantics?.has(child.path!)) {
      node.aliases = [node.id, ...(child.aliases ?? [])];
      node.name += '/' + child.name;
      node.id = child.id;
      node.path = child.path;
      node.aux = child.aux;
      node.priority=child.priority;
      node.children = child.children;
    }
    node.children.sort(compareNodes);
  }

  compact(project);
  return [{ id: owner, name: owner, kind: 'org', children: [project] }];
}

const natural=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
export function compareNodes(a:Node,b:Node){
  return Number(!!a.aux)-Number(!!b.aux) ||
    (a.priority??100)-(b.priority??100) ||
    Number(a.semanticOrder===undefined)-Number(b.semanticOrder===undefined) ||
    (a.semanticOrder??0)-(b.semanticOrder??0) ||
    Number(a.kind==='file')-Number(b.kind==='file') ||
    natural.compare(a.name,b.name)||a.name.localeCompare(b.name);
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
