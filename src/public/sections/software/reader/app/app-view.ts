import type { ReadingSession } from './session';
import { type Node } from '../navigation/model';
import type { AnnSelect } from '../../../../../shared/design/controls/agents/select';
import { FileView } from '../reading/file-view';
import { fileKind, githubUrl } from '../reading/content';
import { mountNavigation } from '../navigation/navigation';
import { readingLink } from '../workspace/links';
import { errorMessage } from '../workspace/preferences';

type Actions = {
  select:(node:Node,fragment?:string)=>void;
  followPath:(target:string,fragment?:string)=>boolean;
  render:(animate?:boolean)=>void; closeFile:()=>void;
  browseRepository:(target:string)=>void; browseOwner:(target:string)=>void;
};

// 每次会话变化时更新顶栏、文件和目录；界面操作通过 actions 交给应用处理。
// 窗口宽度变化只更新显示，不改变实际阅读版本。
export function mountReaderView(root:HTMLElement,s:ReadingSession,actions:Actions){
 const $=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
 const stage=$('[data-stage]'),reading=$('[data-reading]'),file=$('[data-file]');
 const repository=$<AnnSelect>('#reader-repository');
 const fileView=new FileView(file,actions.followPath,()=>{
   if(s.snapshot&&!s.core.isAccessible(s.snapshot.repository)){s.clearReading();s.notice('仓库已不再公开 (404)');actions.render(true);return true;}
   return false;
 });
 const navigation=mountNavigation(root,actions.select);
 let displayed='',lastWidth=0;
 const current=()=>s.current;
 function setChoices(key: string, control: AnnSelect, choices: {value: string; label: string; group?:string}[], selected: string) {
  $('[data-' + key + ']').hidden = !choices.length;
  const signature = JSON.stringify(choices);
  if (typeof control.setOptions !== 'function') return;
  if (control.dataset.signature !== signature) {
   control.setOptions(choices, selected);
   control.dataset.signature = signature;
  } else if (control.value !== selected) control.value = selected;
 }


 // 顶部选择入口保持稳定；仓库菜单末项是打开其他仓库，选择后立即恢复原选项。
 // GitHub 链接指向实际阅读的版本，删除项指向比较基准。
 // 当前所有者和仓库始终显示，即使没有关注或已被筛选条件隐藏。
 // 复制阅读链接时，与 GitHub 链接指向同一固定版本和路径（包括已删除文件所在的旧版本），不带比较状态或追踪分支。
 function updateToolbar() {
  const {settings,owner,repo,snapshot,busy}=s;
  const group=owner?'当前所有者 · '+owner:'当前仓库';
  const repos:{value:string;label:string;group?:string}[]=s.visibleRepos().map(item=>({value:item.fullName,label:item.fullName,group}));
  if(repo&&!repos.some(item=>item.value===repo))repos.unshift({value:repo,label:repo,group});
  if(!repo)repos.unshift({value:'',label:'选择仓库',group});
  for(const value of settings.owners.filter(value=>value!==owner))repos.push({value:'owner:'+value,label:'切换到 '+value+'…',group:'关注的所有者'});
  repos.push({value:'__open__',label:'打开仓库或关注所有者…',group:'添加阅读来源'});
  setChoices('repository',repository,repos,repo);
  $('[data-branch]').hidden=!snapshot;
  const separator=root.querySelector<HTMLElement>('.reader-separator');if(separator)separator.hidden=!snapshot;
  const link = $<HTMLAnchorElement>('[data-github]');
  const copy=$<HTMLButtonElement>('[data-copy-link]');
  link.hidden=copy.hidden=!snapshot;copy.disabled=busy;
  const status=$<HTMLButtonElement>('[data-repository-status]');status.hidden=!snapshot;status.disabled=busy;
  const lastStatus=s.repositoryStatus.get(repo);
  status.dataset.state=lastStatus?.state??'unknown';
  status.title=lastStatus?'工程状态 · '+lastStatus.summary+'（'+new Date(lastStatus.checkedAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+' 获取）':'工程状态（尚未获取）';
  status.setAttribute('aria-description',status.title);
  const semantic=$<HTMLButtonElement>('[data-semantic-toggle]');
  semantic.hidden=!s.semantics;semantic.disabled=busy;
  semantic.setAttribute('aria-pressed',String(s.semanticEnabled));
  const target=linkTarget();
  if(target)link.href=githubUrl(target.snapshot,target.path,target.tree);
  if(current()?.missing){link.hidden=true;copy.hidden=true;}
  const trigger=repository.querySelector<HTMLButtonElement>('.ann-select-trigger');
  if(trigger)trigger.disabled=busy;
  const empty = $('[data-empty]');
  empty.hidden = !!snapshot;
  $('[data-empty-message]').textContent=busy?'正在载入公开仓库…':'打开公开仓库，或关注 GitHub 组织与账户。';
  $<HTMLButtonElement>('[data-empty-open]').disabled=busy;
 }


 function linkTarget(){
  const {snapshot,baseline,difference}=s;
  if(!snapshot||current()?.missing)return;
  return {snapshot:difference&&!difference.after&&baseline?baseline:snapshot,
   path:difference?.path??current()?.path??'',
   tree:difference?(difference.after??difference.before)?.type==='tree':current()?.kind!=='file'};
 }

 // 只有仓库、提交、文件、正文模式或比较基准改变时才重新读取文件。
 // 换行和全屏仅更新显示，页内锚点可直接滚动到对应标题。
 function drawFile() {
  const {repo,snapshot,baseline,difference,changes,full,source,wrap,anchor}=s;
  const node = current();
  const target = difference?.path ?? node?.path;
  const open = !!snapshot && !!target && (node?.kind === 'file' || !!difference);
  reading.hidden = !open;
  reading.classList.toggle('is-full', full || stage.clientWidth < 700);
  if (!open || !snapshot || !target) {
   if (displayed) fileView.clear();
   displayed = '';
   return;
  }
  const kind = fileKind(target);
  $('[data-filename]').textContent = target.split('/').at(-1) ?? target;
  const counts=s.lineCounts.get(target);
  $('[data-filemeta]').textContent=counts?'+'+counts.added+' −'+counts.removed:'';
  $('[data-filename]').title=target;
  const semantic=s.semanticChanges.get(target),detail=$('[data-semantic-detail]');
  detail.hidden=!semantic;detail.replaceChildren();
  if(semantic){
    const title=document.createElement('strong');title.textContent='语义变化';detail.append(title);
    for(const [key,label] of [['name','职责'],['method','建设方式'],['leaf','末端目录']] as const){
      const a=semantic.before?.[key],b=semantic.after?.[key];if(a===b)continue;
      const row=document.createElement('div');row.textContent=label+'：'+(a??'未定义')+' → '+(b??'未定义');detail.append(row);
    }
  }
  $('[data-source]').hidden = kind !== 'markdown' || !!difference;
  $('[data-source]').textContent = source ? '预览' : '源码';
  $('[data-diff]').hidden = !baseline || !changes.some(item => item.path === target) ||
   (!!difference && (!difference.after || node?.path !== target));
  $('[data-diff]').textContent = difference ? '正文' : '差异';
  $('[data-wrap]').hidden = !difference && kind !== 'text' && !source;
  $('[data-wrap]').textContent = wrap ? '不换行' : '换行';
  $('[data-full]').textContent = full ? '退出全屏' : '全屏';
  $('[data-full]').hidden = stage.clientWidth < 700;
  file.classList.toggle('is-wrapped', wrap);
  const key = JSON.stringify([repo, snapshot.commit, target, source, difference && baseline?.commit,s.accessRevision]);
  if (key === displayed) {
   if (anchor) fileView.scrollTo(anchor);
  } else {
   displayed = key;
   void fileView.show(snapshot, target, source, difference && baseline ? { baseline, change: difference } : undefined, anchor);
  }
  s.anchor = undefined;
 }


 function drawNav(animate:boolean){
  navigation({path:s.path,reading:s.current?.kind==='file'||!!s.difference,full:s.full,
    version:(s.snapshot?.commit??'')+':'+(s.baseline?.commit??'')+':'+s.navigationRevision,animate,marks:s.baseline?s.marks:undefined,semanticChanges:s.semanticChanges,lineCounts:s.lineCounts});
 }
 function render(animate:boolean){updateToolbar();drawFile();drawNav(animate);}
 function bind(commands:{settings:()=>void;openRepository:()=>void;repositoryStatus:()=>void;escape:()=>void}){
  repository.addEventListener('change',()=>{
   const target=repository.value;
   if(target==='__open__'){repository.value=s.repo;commands.openRepository();}
   else if(target.startsWith('owner:'))actions.browseOwner(target.slice(6));
   else if(target)actions.browseRepository(target);
  });
  $('[data-empty-open]').onclick=commands.openRepository;
  const more=$<HTMLButtonElement>('[data-more-toggle]'), menu=$('[data-more-actions]');
  const closeMore=(focus=false)=>{menu.hidden=true;more.setAttribute('aria-expanded','false');if(focus)more.focus();};
  more.onclick=()=>{if(!menu.hidden)closeMore();else{menu.hidden=false;more.setAttribute('aria-expanded','true');}};
  menu.addEventListener('click',()=>closeMore());
  document.addEventListener('pointerdown',event=>{if(!(event.target instanceof window.Node)||!more.parentElement?.contains(event.target))closeMore();});
  more.parentElement?.addEventListener('focusout',event=>{if(!more.parentElement?.contains((event as FocusEvent).relatedTarget as globalThis.Node|null))closeMore();});
  root.addEventListener('keydown',event=>{if(event.key==='Escape'&&!menu.hidden){event.preventDefault();closeMore(true);}});
  $('[data-semantic-toggle]').onclick=()=>{s.toggleSemantic();actions.render();};
  $('[data-copy-link]').onclick=async()=>{
   const target=linkTarget();
   if(!target)return;
   try{
    await navigator.clipboard.writeText(readingLink({repo:target.snapshot.repository,commit:target.snapshot.commit,path:target.path}));
    s.notice('已复制阅读链接。');
   }catch(error){s.notice('无法复制阅读链接：'+errorMessage(error));}
  };
  $('[data-close]').onclick=actions.closeFile;
  $('[data-source]').onclick=()=>{s.source=!s.source;drawFile();};
  $('[data-wrap]').onclick=()=>{s.wrap=!s.wrap;drawFile();};
  $('[data-full]').onclick=()=>{s.full=!s.full;actions.render(true);};
  $('[data-diff]').onclick=()=>{s.difference=s.difference?undefined:s.changes.find(change=>change.path===s.currentPath);actions.render(true);};
  $('[data-settings-open]').onclick=commands.settings;
  $('[data-repository-status]').onclick=commands.repositoryStatus;
  root.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.defaultPrevented)commands.escape();});
  new ResizeObserver(()=>{
   const width=stage.clientWidth;if(width===lastWidth)return;lastWidth=width;
   drawFile();drawNav(true);
  }).observe(stage);
 }
 return {render,bind};
}
