import type { ReadingSession } from './session';
import type { Node } from './navigation/model';
import type { AnnSelect } from '../../../../shared/design/controls/agents/select';
import { FileView } from './reading/view';
import { fileKind, githubUrl } from './reading/reading';
import { mountNavigation } from './navigation/navigation';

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
 // 待实现设计：候选所有者由关注名单和当前所有者组成；临时所有者不写入关注设置。
 // 当前仓库即使被隐藏或归档也参与显示，切换控件仍只在多个候选时出现。
 // 未打开仓库时显示简洁的打开入口，不再提示必须先关注；与阅读有关的按钮禁用或隐藏。
 // 复制链接以正在阅读的固定提交和文件/目录为目标，使用当前页面地址生成 repo、commit、path，
 // 可附带有效的追踪 branch。比较本身不进入链接；已删除项按实际读取的基准提交生成链接。
 // 链接与 GitHub 链接使用相同的目标判断，复制成功或失败通过现有提示区反馈。
 function updateToolbar() {
  const {path,settings,owner,repo,tracked,snapshot,baseline,difference,busy}=s;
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
  setChoices('org', organization, settings.owners.map(value => ({value,label:value})), owner);
  setChoices('repository', repository, s.visibleRepos().map(item => ({value: item.fullName, label: item.fullName.split('/')[1]})), repo);
  $('[data-tracked-label]').textContent=tracked;
  const link = $<HTMLAnchorElement>('[data-github]');
  link.hidden = !snapshot;
  if (snapshot) {
   const target = difference?.path ?? current()?.path;
   const deleted = difference && !difference.after;
   const tree = difference ? (difference.after ?? difference.before)?.type === 'tree' : current()?.kind !== 'file';
   link.href = githubUrl(deleted && baseline ? baseline : snapshot, target, tree);
  }
  $('[data-status]').textContent = snapshot
   ? repo + ' · ' + tracked + ' · ' + snapshot.commit.slice(0, 7)
   : (owner || '公开仓库');
  for (const selector of ['[data-reset]', '[data-search-open]']) {
   $<HTMLButtonElement>(selector).disabled = busy || !snapshot;
  }
  const exit=$<HTMLButtonElement>('[data-compare-exit]');
  exit.hidden=!baseline;exit.disabled=busy;
  const empty = $('[data-empty]');
  empty.hidden = !!snapshot;
  empty.textContent = busy ? '正在载入公开仓库…' : '从设置中关注所有者或刷新仓库列表。';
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
 function bind(commands:{settings:()=>void;search:()=>void;endComparison:()=>void;escape:()=>void}){
  repository.addEventListener('change',()=>actions.browseRepository(repository.value));
  organization.addEventListener('change',()=>actions.browseOwner(organization.value));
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
