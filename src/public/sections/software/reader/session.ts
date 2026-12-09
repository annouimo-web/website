import { type Reader, type Repository, type Branch, type Snapshot, type FileChange } from '@annouimo-web/reader';
import { loadPreferences, savePreferences, type Position } from './preferences';
import { makeTree, findPath, type Node } from './navigation/model';
import { comparisonView, type NodeMark, type ChangeCounts } from './git/comparison';

export type Active = () => boolean;

// 会话只保存状态，不直接操作界面。追踪分支和实际阅读的提交彼此独立：
// tip 是分支已知的最新提交，snapshot 是正在阅读的固定版本。
// baseline 是本次比较的起点，可能不同于设置中保存的基准。
export class ReadingSession {
  readonly settings = loadPreferences();
  // 待实现设计：当前所有者、仓库与关注列表相互独立。初始阅读对象由入口决定，
  // 不从关注列表自动选择；临时阅读也保存最近位置，并可在下次通用入口恢复。
  owner = this.settings.lastReading?.repo.split('/')[0] ?? this.settings.owners[0] ?? '';
  repo = '';
  tracked = '';
  tip = '';
  snapshot?: Snapshot;
  baseline?: Snapshot;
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

  // 本地设置保存最近一次阅读位置；本次会话还记住每个访问过的仓库的位置。
  // 这些设置与 Core 的文件缓存分开保存。
  persist() {
    if (this.snapshot) {
      const position = { repo:this.repo, branch:this.tracked, commit:this.snapshot.commit, path:this.currentPath };
      this.settings.lastReading = position;
      this.remembered.delete(this.repo);
      this.remembered.set(this.repo, position);
    }
    savePreferences(this.settings);
  }
  // 待实现设计：归档、隐藏仅影响仓库发现和切换列表，不限制直接打开。
  // 当前仓库即使被过滤或未关注，也保留在当前阅读界面。
  visibleRepos() {
    return this.repos.filter(item => (this.settings.archived || !item.archived) && !this.settings.hidden.includes(item.fullName));
  }

  // 比较期间打开有变化的文件时默认显示差异，普通文件仍显示正文。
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

  // 切换阅读版本或开始、结束比较时重建目录。
  // 比较期间目录包含两个版本的路径，原路径找不到时逐级返回上层目录；
  // 实际文件内容仍从各自的固定版本读取。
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

  // 离开仓库或确认失去访问权限时，清空旧版本及其目录和比较结果。
  clearReading() {
    this.snapshot=this.baseline=this.navigationSnapshot=undefined;
    this.difference=this.marks=undefined;
    this.changes=[]; this.totals={A:0,M:0,D:0};
    this.roots=[]; this.path=[];
  }

  // 切换阅读提交统一经过 installSnapshot，再恢复阅读路径。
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

  // 待实现设计：取消关注只移除关注名单中的所有者，不清除最近阅读位置、
  // 会话中的阅读记录或缓存，也不关闭当前正在阅读的仓库。
  // 取消关注会清除相关阅读位置，但不会删除 Core 中的公开文件缓存。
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
