import { type Reader, type Repository, type Branch, type Snapshot, type FileChange } from '@annouimo-web/reader';
import { loadPreferences, savePreferences, type Position } from '../workspace/preferences';
import { makeTree, findPath, type Node } from '../navigation/model';
import { readSemantic, semanticSnapshot, compareSemantic, type SemanticMap, type SemanticChange } from '../navigation/semantic';
import { comparisonView, type NodeMark, type ChangeCounts } from '../git/comparison';

import { filterRepositories } from '../workspace/repositories';
import { countChangedLines, type LineCounts } from '../reading/content';

export type Active = () => boolean;

// 会话只保存状态，不直接操作界面。追踪分支和实际阅读的提交彼此独立：
// tip 是分支已知的最新提交，snapshot 是正在阅读的固定版本。
// 基准只由用户主动确认推进；日常阅读自动显示相对于保存基准的变化。
export class ReadingSession {
  readonly settings = loadPreferences();
  owner = '';
  repo = '';
  tracked = '';
  tip = '';
  snapshot?: Snapshot;
  baseline?: Snapshot;
  repos: Repository[] = [];
  branches: Branch[] = [];
  roots: Node[] = [];
  path: Node[] = [];
  changes: FileChange[] = [];
  difference?: FileChange;
  marks?: ReadonlyMap<string, NodeMark>;
  totals: ChangeCounts = { A:0, M:0, D:0 };
  navigationSnapshot?: Snapshot;
  semantics?: SemanticMap;
  semanticEnabled = true;
  semanticChanges = new Map<string,SemanticChange>();
  lineCounts = new Map<string,LineCounts>();
  private analysisKey = '';
  private attempted = new Set<string>();
  private analyzedKey = '';
  navigationRevision = 0;
  accessRevision = 0;
  retryAccess(){this.accessRevision++;this.attempted.clear();this.analyzedKey='';}
  full = false;
  source = false;
  wrap = true;
  anchor?: string;
  busy = false;
  // 只记住主动读取的状态；不同仓库各自独立，不写入持久化设置。
  readonly repositoryStatus=new Map<string,{state:'active'|'success'|'failure'|'neutral'|'unavailable';checkedAt:number;summary:string}>();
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
    if (this.snapshot && !this.current?.missing) {
      const position = { repo:this.repo, branch:this.tracked, commit:this.snapshot.commit, path:this.currentPath };
      this.settings.lastReading = position;
      this.remembered.delete(this.repo);
      this.remembered.set(this.repo, position);
    }
    savePreferences(this.settings);
  }
  visibleRepos() {
    return filterRepositories(this.repos,this.settings.archived).filter(item=>!this.settings.hidden.includes(item.fullName));
  }

  // 比较期间打开有变化的文件时默认显示差异，普通文件仍显示正文。
  select(node:Node, fragment?:string) {
    if(node.missing && node.kind==='file'){this.notice('文件不存在：'+node.path);return;}
    this.anchor = fragment;
    this.path = findPath(this.roots, node.id);
    this.difference = node.kind==='file' ? this.changes.find(change=>change.path===node.path) : undefined;
    this.full = this.source = false;
    this.notice('');
    this.persist();
  }
  followPath(target:string, fragment?:string) {
    const node = findPath(this.roots, target ? this.repo+'/'+target : this.repo).at(-1);
    if (!node || (node.missing && node.kind==='file')) return false;
    this.select(node, fragment);
    return true;
  }

  // 切换阅读版本或开始、结束比较时重建目录。
  // 比较期间目录包含两个版本的路径，原路径找不到时逐级返回上层目录；
  // 实际文件内容仍从各自的固定版本读取。
  rebuild(previousPath = this.currentPath) {
    if (!this.snapshot) return;
    const {changes, marks, totals, entries} = comparisonView(this.snapshot, this.baseline);
    const key=this.snapshot.repository+':'+this.snapshot.commit+':'+(this.baseline?.commit??'');
    if(key!==this.analysisKey){this.analysisKey=key;this.analyzedKey='';this.semanticChanges=new Map();this.lineCounts=new Map();this.attempted.clear();}
    this.changes=changes; this.marks=marks; this.totals=totals;
    this.navigationSnapshot={...this.snapshot, entries};
    this.rebuildNavigation(previousPath);
    this.difference=this.current?.kind==='file' ? changes.find(change=>change.path===this.currentPath) : undefined;
    this.full=this.source=false;
    this.persist();
  }

  // 两个语义文件均可读取时才比较；读取失败不推断语义删除。
  // 预先计算少量文件的精确行差异，避免匿名 GitHub 限额被批量读取耗尽。
  async analyze(render:()=>void, selectedOnly=false){
    const current=this.snapshot,baseline=this.baseline,key=this.analysisKey;
    const lowQuota=()=>{const quota=this.core.rateLimit;return this.core.coolingDown||!!quota&&quota.reset>Date.now()/1000&&quota.remaining<=8;};
    if(!current||!baseline||current.commit===baseline.commit||lowQuota())return;
    const valid=()=>this.analysisKey===key&&this.snapshot?.commit===current.commit&&this.baseline?.commit===baseline.commit;
    if(!selectedOnly){
      if(this.analyzedKey===key)return;
      this.analyzedKey=key;
      const [before,after]=await Promise.all([semanticSnapshot(baseline),semanticSnapshot(current)]);
      if(!valid())return;
      if(before&&after){this.semanticChanges=compareSemantic(before,after);this.navigationRevision++;render();}
      else if(lowQuota()){this.analyzedKey='';return;}
    }
    const candidates=this.changes.filter(c=>!this.attempted.has(c.path)&&(selectedOnly?c.path===this.currentPath:!this.lineCounts.has(c.path)));
    // 自动分析至多四个文本文件；打开其他文件时按需补足。
    const jobs=candidates.filter(c=>[c.before,c.after].every(e=>!e||e.type==='blob'&&(e.size??Infinity)<=256*1024)).slice(0,selectedOnly?1:4);
    for(const change of jobs){
      if(!valid()||lowQuota())return;
      this.attempted.add(change.path);
      const counts=await countChangedLines(current,baseline,change);
      if(!valid())return;
      if(counts){this.lineCounts.set(change.path,counts);this.navigationRevision++;render();}
      else if(lowQuota()){this.attempted.delete(change.path);return;}
    }
  }

  private rebuildNavigation(previousPath = this.currentPath) {
    if (!this.navigationSnapshot) return;
    this.roots=makeTree(this.repo, this.navigationSnapshot, this.semantics, this.semanticEnabled);
    this.navigationRevision++;
    let candidate=previousPath;
    for (;;) {
      this.path=findPath(this.roots,candidate ? this.repo+'/'+candidate : this.repo);
      if((this.path.length && !(this.current?.missing && this.current.kind==='file')) || !candidate) break;
      candidate=candidate.includes('/') ? candidate.slice(0,candidate.lastIndexOf('/')) : '';
    }
  }

  toggleSemantic() {
    if (!this.semantics) return;
    this.semanticEnabled=!this.semanticEnabled;
    this.rebuildNavigation();
    this.persist();
  }

  // 离开仓库或确认失去访问权限时，清空旧版本及其目录和比较结果。
  clearReading() {
    this.snapshot=this.baseline=this.navigationSnapshot=undefined;
    this.difference=this.marks=undefined;
    this.changes=[]; this.totals={A:0,M:0,D:0};
    this.roots=[]; this.path=[];
    this.semantics=undefined;this.semanticEnabled=true;this.semanticChanges.clear();this.lineCounts.clear();this.attempted.clear();this.analysisKey=this.analyzedKey='';this.navigationRevision++;
  }

  // 切换阅读提交统一经过 installSnapshot，再恢复阅读路径。
  installSnapshot(next:Snapshot, branch:string, head:string, path:string, semantics?:SemanticMap) {
    if (this.snapshot?.repository !== next.repository) this.semanticEnabled=true;
    this.semantics=semantics;
    this.snapshot=next; this.tracked=branch; this.tip=head;
    if(this.baseline && this.baseline.repository!==this.repo) this.baseline=undefined;
    this.rebuild(path);
  }

  async openCommit(commit:string,active:Active) {
    const next=await this.core.open(this.repo,commit);
    if(!active())return;
    const semantics=await readSemantic(next);
    if(active())this.installSnapshot(next,this.tracked,this.tip,this.currentPath,semantics);
  }

  rememberedPosition(repo:string) { return this.remembered.get(repo); }
  preferredRepository(owner:string) {
    return [...this.remembered.keys()].reverse().find(repo=>repo.startsWith(owner+'/'));
  }

  // 取消关注只修改关注名单，保留当前阅读、历史位置和缓存。
  unfollow(owner:string) {
    this.settings.owners=this.settings.owners.filter(value=>value!==owner);
    savePreferences(this.settings);
  }
  clearOwner() {
    this.owner=this.repo=this.tracked=this.tip='';
    this.repos=[];this.branches=[];this.clearReading();
  }
}
