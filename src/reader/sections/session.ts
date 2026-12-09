import { Reader, GitHubError, type Repository, type Branch, type Snapshot, type FileChange } from '@annouimo-web/reader';
import { loadPreferences, savePreferences, type Position } from './agents/preferences';
import { makeTree, findPath, type Node } from './navigation/model';
import { comparisonView } from './git/comparison';
import type { NodeMark, ChangeCounts } from './navigation/agents/navigation';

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

  constructor(readonly core: Reader, private readonly notice: (message:string)=>void) {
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

  private install(next:Snapshot, branch:string, head:string, path:string) {
    this.snapshot=next; this.tracked=branch; this.tip=head;
    if(this.baseline && this.baseline.repository!==this.repo) this.baseline=undefined;
    this.rebuild(path);
  }

  /** 仓库切换优先恢复记忆中的版本和路径；失效提交才回退分支 HEAD。
   * 仅在读取成功且仍是最新操作时替换当前会话。 */
  async browseRepository(target:string, active:Active) {
    const available=await this.core.listBranches(target);
    if(!active())return;
    const saved=this.remembered.get(target);
    const defaultBranch=this.repos.find(item=>item.fullName===target)?.defaultBranch;
    const branch=available.find(item=>item.name===saved?.branch)
      ?? available.find(item=>item.name===(target==='annouimo-web/website'?'dev':defaultBranch))
      ?? available.find(item=>item.name===defaultBranch) ?? available[0];
    if(!branch){
      this.repo=target; this.branches=available; this.tracked=this.tip='';
      this.clearReading(); this.notice('此仓库没有可读分支。'); return;
    }
    let next:Snapshot;
    try { next=await this.core.open(target,saved?.branch===branch.name?saved.commit:branch.commit); }
    catch(error){
      if(!(error instanceof GitHubError)||error.status!==404||!saved||saved.commit===branch.commit)throw error;
      next=await this.core.open(target,branch.commit);
    }
    if(!active())return;
    this.repo=target;this.branches=available;this.baseline=undefined;
    this.install(next,branch.name,branch.commit,saved?.path??'');
  }

  /** 关注所有者只是发现仓库，不预先加载各仓库的文件或历史。
   * 刷新时若旧仓库消失，额外验证公开性，不能以旧缓存继续展示已撤销内容。 */
  async browseOwner(target:string, active:Active, refresh=false) {
    const items=await this.core.listRepositories(target,refresh);
    if(!active())return;
    const previousRepo=this.owner===target?this.repo:'';
    if(refresh&&previousRepo&&!items.some(item=>item.fullName===previousRepo)){
      try{await this.core.listBranches(previousRepo,true);}
      catch(error){if(this.core.isAccessible(previousRepo))throw error;}
      if(!active())return;
    }
    this.owner=target;this.repos=items;
    const visible=this.visibleRepos();
    if(visible.some(item=>item.fullName===previousRepo)&&this.snapshot)return;
    const preferred=[...this.remembered.keys()].reverse().find(item=>item.startsWith(target+'/'));
    const next=visible.find(item=>item.fullName===preferred)
      ??visible.find(item=>item.fullName==='annouimo-web/website')??visible[0];
    this.clearReading();this.repo=this.tracked=this.tip='';this.branches=[];
    if(next)await this.browseRepository(next.fullName,active);
  }

  async openCommit(commit:string,active:Active) {
    const next=await this.core.open(this.repo,commit);
    if(active())this.install(next,this.tracked,this.tip,this.currentPath);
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
