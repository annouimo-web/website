import type { ReadingSession } from './session';
import { nodeName, type Node } from '../navigation/model';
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
 const repository=$<AnnSelect>('#reader-repository'),organization=$<AnnSelect>('#reader-org');
 const fileView=new FileView(file,actions.followPath);
 const navigation=mountNavigation(root,actions.select);
 let displayed='',lastWidth=0;
 const current=()=>s.current;
 function button(label:string,action:()=>void){
  const el=document.createElement('button');el.type='button';el.textContent=label;el.onclick=action;return el;
 }
 function setChoices(key: string, control: AnnSelect, choices: {value: string; label: string}[], selected: string) {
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
  const {path,settings,owner,repo,tracked,snapshot,baseline,busy}=s;
  const crumb = $('[data-breadcrumb]');
  crumb.replaceChildren();
  for (const node of path.filter(node => node.kind !== 'org')) {
   if (crumb.childElementCount) {
    const separator = document.createElement('span');
    separator.textContent = '›';
    separator.setAttribute('aria-hidden', 'true');
    crumb.append(separator);
   }
   const label=button(nodeName(node), () => actions.select(node));label.title=node.name;crumb.append(label);
  }
  crumb.scrollLeft = crumb.scrollWidth;
  const owners=[...new Set([...settings.owners,...(owner?[owner]:[])])].map(value=>({value,label:value}));
  if(!owner&&owners.length)owners.unshift({value:'',label:'选择所有者'});
  setChoices('org',organization,owners,owner);
  const repos=s.visibleRepos().map(item=>({value:item.fullName,label:item.fullName.split('/')[1]}));
  if(repo&&!repos.some(item=>item.value===repo))repos.unshift({value:repo,label:repo.split('/')[1]});
  if(!repo)repos.unshift({value:'',label:'选择仓库'});
  repos.push({value:'__open__',label:'打开其他仓库…'});
  setChoices('repository',repository,repos,repo);
  $('[data-context]').hidden=false;
  const separators=root.querySelectorAll<HTMLElement>('.reader-context .reader-separator');
  separators[0].hidden=!owners.length;separators[1].hidden=!snapshot;
  $('[data-branch]').hidden=!snapshot;
  const sha=$('[data-reading-sha]');sha.hidden=!snapshot||snapshot.commit===s.tip;
  sha.textContent=snapshot?.commit.slice(0,7)??'';sha.title='正在阅读的固定提交';
  const link = $<HTMLAnchorElement>('[data-github]');
  const copy=$<HTMLButtonElement>('[data-copy-link]');
  link.hidden=copy.hidden=!snapshot;copy.disabled=busy;
  const semantic=$<HTMLButtonElement>('[data-semantic-toggle]');
  semantic.hidden=!s.semantics;semantic.disabled=busy;
  semantic.setAttribute('aria-pressed',String(s.semanticEnabled));
  const target=linkTarget();
  if(target)link.href=githubUrl(target.snapshot,target.path,target.tree);
  if(current()?.missing){link.hidden=true;copy.hidden=true;}
  $('[data-status]').textContent = snapshot
   ? repo + ' · ' + tracked + ' · ' + snapshot.commit.slice(0, 7)
   : (owner || '尚未打开仓库');
  for(const control of [organization,repository]){
   const trigger=control.querySelector<HTMLButtonElement>('.ann-select-trigger');
   if(trigger)trigger.disabled=busy||!control.querySelector('[role="option"]');
  }
  const exit=$<HTMLButtonElement>('[data-compare-exit]');
  exit.hidden=!baseline;exit.disabled=busy;
  const empty = $('[data-empty]');
  empty.hidden = !!snapshot;
  $('[data-empty-message]').textContent=busy?'正在载入公开仓库…':'打开 GitHub 公开仓库';
  $<HTMLButtonElement>('[data-empty-open]').disabled=busy;
  crumb.hidden=!path.length;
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
  const entry = snapshot.entries.find(item => item.path === target) ?? difference?.before;
  $('[data-filename]').textContent = target.split('/').at(-1) ?? target;
  $('[data-filemeta]').textContent = target + (entry?.size === undefined ? '' : ' · ' + entry.size.toLocaleString() + ' B');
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
  const key = JSON.stringify([repo, snapshot.commit, target, source, difference && baseline?.commit]);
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
    version:(s.snapshot?.commit??'')+':'+(s.baseline?.commit??'')+':'+s.navigationRevision,animate,marks:s.baseline?s.marks:undefined});
 }
 function render(animate:boolean){updateToolbar();drawFile();drawNav(animate);}
 function bind(commands:{settings:()=>void;openRepository:()=>void;endComparison:()=>void;escape:()=>void}){
  repository.addEventListener('change',()=>{
   const target=repository.value;
   if(target==='__open__'){repository.value=s.repo;commands.openRepository();}
   else if(target)actions.browseRepository(target);
  });
  organization.addEventListener('change',()=>{if(organization.value)actions.browseOwner(organization.value);});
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
  $('[data-compare-exit]').onclick=commands.endComparison;
  root.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.defaultPrevented)commands.escape();});
  new ResizeObserver(()=>{
   const width=stage.clientWidth;if(width===lastWidth)return;lastWidth=width;
   drawFile();drawNav(true);
  }).observe(stage);
 }
 return {render,bind};
}
