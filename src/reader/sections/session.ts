import { type Reader, type Repository, type Branch, type Snapshot, type FileChange } from '@annouimo-web/reader';
import { loadPreferences, savePreferences, type Position } from './agents/preferences';
import { makeTree, findPath, type Node } from './navigation/model';
import { comparisonView, type NodeMark, type ChangeCounts } from './git/comparison';

export type Active = () => boolean;

/** 一个阅读会话：关注的仓库、追踪分支和当前固定版本。
 * 这里不操作 DOM；目录与正文从同一快照派生。比较状态不修改 GitHub。
 * 只有显式切换版本才替换 snapshot。 */
export class ReadingSession {
  readonly settings = loadPreferences();
  owner = this.settings.lastReading?.repo.split('/')[0] ?? this.settings.owners[0] ?? '';
  repo = '';
  tracked = '';                         // 关注哪个分支的更新
  tip = '';                             // 该分支已知的最新提交
  snapshot?: Snapshot;                  // 此刻实际阅读的提交
  baseline?: Snapshot;                  // 本次比较的固定起点，不等于已保存基准
  compareKind: 'baseline' | 'temporary' = 'baseline';
  repos: Repository[] = [];
  branches: Branch[] = [];
  roots: Node[] = [];
  path: Node[] = [];
  changes: FileChange[] = [];
  difference?: FileChange;
  marks?: ReadonlyMap<string, NodeMark>;
  totals: ChangeCounts = { A:0, M:0, D:0 };
  navigationSnapshot?: Snapshot;
  full = false;
  source = false;
  wrap = true;
  anchor?: string;
  busy = false;
  private readonly remembered = new Map<string, Position>();

  constructor(readonly core: Reader, readonly notice: (message:string)=>void) {
    if (this.settings.lastReading) this.remembered.set(this.settings.lastReading.repo, this.settings.lastReading);
  }

  get current() { return this.path.at(-1); }
  get currentPath() { return this.current?.path ?? ''; }
  get baselineKey() { return this.repo + ':' + this.tracked; }
  get savedBaseline() { return this.settings.baselines[this.baselineKey]; }

  /** 设置独立于 Git 对象缓存。记忆每个仓库在本次会话中的阅读位置。 */
  persist() {
    if (this.snapshot) {
      const position = { repo:this.repo, branch:this.tracked, commit:this.snapshot.commit, path:this.currentPath };
      this.settings.lastReading = position;
      this.remembered.delete(this.repo);
      this.remembered.set(this.repo, position);
    }
    savePreferences(this.settings);
  }
  visibleRepos() {
    return this.repos.filter(item => (this.settings.archived || !item.archived) && !this.settings.hidden.includes(item.fullName));
  }

  // 点击文件时，比较模式默认呈现该文件的差异。关闭比较后回到正文。
  select(node:Node, fragment?:string) {
    this.anchor = fragment;
    this.path = findPath(this.roots, node.id);
    this.difference = node.kind==='file' ? this.changes.find(change=>change.path===node.path) : undefined;
    this.full = this.source = false;
    this.notice('');
    this.persist();
  }
  followPath(target:string, fragment?:string) {
    const node = findPath(this.roots, target ? this.repo+'/'+target : this.repo).at(-1);
    if (!node) return false;
    this.select(node, fragment);
    return true;
  }

  /** 切换版本或比较状态后重建目录；原路径消失时逐级回退。
   * 并集只供导航，文件字节仍来自各自的固定版本。 */
  rebuild(previousPath = this.currentPath) {
    if (!this.snapshot) return;
    const {changes, marks, totals, entries} = comparisonView(this.snapshot, this.baseline);
    this.changes=changes; this.marks=marks; this.totals=totals;
    this.navigationSnapshot={...this.snapshot, entries};
    this.roots=makeTree(this.repo, this.navigationSnapshot);
    let candidate=previousPath;
    for (;;) {
      this.path=findPath(this.roots,candidate ? this.repo+'/'+candidate : this.repo);
      if(this.path.length || !candidate) break;
      candidate=candidate.includes('/') ? candidate.slice(0,candidate.lastIndexOf('/')) : '';
    }
    this.difference=this.current?.kind==='file' ? changes.find(change=>change.path===this.currentPath) : undefined;
    this.full=this.source=false;
    this.persist();
  }

  // 访问撤销或离开仓库时清除所有由旧快照派生的内容。
  clearReading() {
    this.snapshot=this.baseline=this.navigationSnapshot=undefined;
    this.difference=this.marks=undefined;
    this.changes=[]; this.totals={A:0,M:0,D:0};
    this.roots=[]; this.path=[];
  }

  /** 安装固定版本是切换阅读提交的唯一入口。 */
  installSnapshot(next:Snapshot, branch:string, head:string, path:string) {
    this.snapshot=next; this.tracked=branch; this.tip=head;
    if(this.baseline && this.baseline.repository!==this.repo) this.baseline=undefined;
    this.rebuild(path);
  }

  async openCommit(commit:string,active:Active) {
    const next=await this.core.open(this.repo,commit);
    if(active())this.installSnapshot(next,this.tracked,this.tip,this.currentPath);
  }

  rememberedPosition(repo:string) { return this.remembered.get(repo); }
  preferredRepository(owner:string) {
    return [...this.remembered.keys()].reverse().find(repo=>repo.startsWith(owner+'/'));
  }

  /** 取消关注清理阅读位置；公开缓存由独立的缓存操作处理。 */
  unfollow(owner:string) {
    this.settings.owners=this.settings.owners.filter(value=>value!==owner);
    if(this.settings.lastReading?.repo.startsWith(owner+'/'))this.settings.lastReading=undefined;
    for(const name of this.remembered.keys())if(name.startsWith(owner+'/'))this.remembered.delete(name);
    savePreferences(this.settings);
  }
  clearOwner() {
    this.owner=this.repo=this.tracked=this.tip='';
    this.repos=[];this.branches=[];this.clearReading();
  }
}
