import type { ReadingSession } from './session';
import type { Node } from './navigation/model';
import type { AnnSelect } from '../../../../shared/design/controls/agents/select';
import { FileView } from './reading/view';
import { fileKind, githubUrl } from './reading/reading';
import { mountNavigation } from './navigation/navigation';
import { readingLink } from './links';
import { errorMessage } from './preferences';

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
  const single = $('[data-single-' + key + ']');
  $('[data-' + key + ']').hidden = choices.length <= 1;
  single.hidden = choices.length !== 1;
  single.textContent = choices[0]?.label ?? '';
  const signature = JSON.stringify(choices);
  if (typeof control.setOptions !== 'function') return;
  if (control.dataset.signature !== signature) {
   control.setOptions(choices, selected);
   control.dataset.signature = signature;
  } else if (control.value !== selected) control.value = selected;
 }


 // 顶部显示当前仓库和阅读版本。只有多个候选时才显示选择框。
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
   crumb.append(button(node.name, () => actions.select(node)));
  }
  crumb.scrollLeft = crumb.scrollWidth;
  const owners=[...new Set([...settings.owners,...(owner?[owner]:[])])].map(value=>({value,label:value}));
  if(!owner&&owners.length)owners.unshift({value:'',label:'选择所有者'});
  setChoices('org',organization,owners,owner);
  const repos=s.visibleRepos().map(item=>({value:item.fullName,label:item.fullName.split('/')[1]}));
  if(repo&&!repos.some(item=>item.value===repo))repos.unshift({value:repo,label:repo.split('/')[1]});
  if(!repo&&repos.length)repos.unshift({value:'',label:'选择仓库'});
  setChoices('repository',repository,repos,repo);
  $('[data-context]').hidden=!owners.length&&!repo;
  const separators=root.querySelectorAll<HTMLElement>('.reader-context .reader-separator');
  separators[0].hidden=!owner||!repos.length;separators[1].hidden=!tracked;
  $('[data-tracked-label]').textContent=tracked;
  const link = $<HTMLAnchorElement>('[data-github]');
  const copy=$<HTMLButtonElement>('[data-copy-link]');
  link.hidden=copy.hidden=!snapshot;copy.disabled=busy;
  const target=linkTarget();
  if(target)link.href=githubUrl(target.snapshot,target.path,target.tree);
  $('[data-status]').textContent = snapshot
   ? repo + ' · ' + tracked + ' · ' + snapshot.commit.slice(0, 7)
   : (owner || '尚未打开仓库');
  for (const selector of ['[data-reset]', '[data-search-open]']) {
   $<HTMLButtonElement>(selector).disabled = busy || !snapshot;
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
  if(!snapshot)return;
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
    version:(s.snapshot?.commit??'')+':'+(s.baseline?.commit??''),animate,marks:s.baseline?s.marks:undefined});
 }
 function render(animate:boolean){updateToolbar();drawFile();drawNav(animate);}
 function bind(commands:{settings:()=>void;search:()=>void;openRepository:()=>void;endComparison:()=>void;escape:()=>void}){
  repository.addEventListener('change',()=>{if(repository.value)actions.browseRepository(repository.value);});
  organization.addEventListener('change',()=>{if(organization.value)actions.browseOwner(organization.value);});
  $('[data-open-repository]').onclick=$('[data-empty-open]').onclick=commands.openRepository;
  $('[data-copy-link]').onclick=async()=>{
   const target=linkTarget();
   if(!target)return;
   try{
    await navigator.clipboard.writeText(readingLink({repo:target.snapshot.repository,commit:target.snapshot.commit,path:target.path}));
    s.notice('已复制阅读链接。');
   }catch(error){s.notice('无法复制阅读链接：'+errorMessage(error));}
  };
  $('[data-reset]').onclick=()=>actions.followPath('');
  $('[data-close]').onclick=actions.closeFile;
  $('[data-source]').onclick=()=>{s.source=!s.source;drawFile();};
  $('[data-wrap]').onclick=()=>{s.wrap=!s.wrap;drawFile();};
  $('[data-full]').onclick=()=>{s.full=!s.full;actions.render(true);};
  $('[data-diff]').onclick=()=>{s.difference=s.difference?undefined:s.changes.find(change=>change.path===s.currentPath);actions.render(true);};
  $('[data-settings-open]').onclick=commands.settings;
  $('[data-search-open]').onclick=commands.search;
  $('[data-compare-exit]').onclick=commands.endComparison;
  root.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.defaultPrevented)commands.escape();});
  new ResizeObserver(()=>{
   const width=stage.clientWidth;if(width===lastWidth)return;lastWidth=width;
   drawFile();drawNav(true);
  }).observe(stage);
 }
 return {render,bind};
}
