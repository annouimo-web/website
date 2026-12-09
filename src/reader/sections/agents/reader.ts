import {snapshots,makeTree,findPath,getLevels,layout,type Node} from './model';
import type {AnnSelect} from '../../../shared/design/controls/agents/select';
const icons:Record<string,string>={
 org:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M3 14V2h10v12M1 14h14M6 5h1m2 0h1M6 8h1m2 0h1M7 14v-3h2v3"/></svg>',
 repo:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M3 2h10v12H4a2 2 0 0 1-2-2V4a2 2 0 0 1 1-2ZM3 11h10M5 5h5"/></svg>',
 dir:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M1.5 4h5l2 2h6v7H1.5z" stroke-linejoin="round"/></svg>',
 file:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M4 1.5h5l4 4v9H4zM9 2v4h4M6 9h5M6 11h4"/></svg>'
};
export function mountReader(root:HTMLElement){
 const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
 const stage=$('[data-stage]'),navigation=$('[data-navigation]'),tree=$('[data-tree]'),columns=$('[data-columns]'),reading=$('[data-reading]'),file=$('[data-file]');
 const version=$<AnnSelect>('#reader-version'),repository=$<AnnSelect>('#reader-repository'),organization=$<AnnSelect>('#reader-org');
 const versions=new Map<string,string>();for(const s of snapshots)if(!versions.has(s.repo))versions.set(s.repo,s.branch);
 let roots=makeTree(versions),path:Node[]=findPath(roots,snapshots[0].repo),full=false,source=false,wrap=true;
 const remembered=new Map<string,string>(), rememberedRepos=new Map<string,string>();
 let displayed='',lastRepo='',lastOrg='',lastLayout='',lastWidth=0;
 const scroll=new Map<string,number>();
 const base=import.meta.env.BASE_URL.replace(/\/$/,'');
 const current=()=>path.at(-1);
 const snap=()=>snapshots.find(s=>s.repo===current()?.repo&&s.branch===versions.get(s.repo));
 const button=(text:string,action:()=>void)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=action;return b};
 function select(n:Node){path=findPath(roots,n.id);full=false;source=false;render(true)}
 function close(){if(current()?.kind==='file'){path=path.slice(0,-1);full=false;source=false;render(true)}}
 function makeNode(n:Node,depth=0,compressed=false){
  const el=$<HTMLTemplateElement>('[data-node-template]').content.firstElementChild!.cloneNode(true) as HTMLButtonElement;
  el.dataset.node=n.id;el.title=n.name;el.style.setProperty('--depth',String(depth));
  el.querySelector('[data-icon]')!.innerHTML=icons[n.kind];
  el.querySelector('[data-name]')!.textContent=n.name;
  el.querySelector('[data-arrow]')!.textContent=n.kind==='file'?'':compressed&&path.some(p=>p.id===n.id)?'⌄':'›';
  el.classList.toggle('is-muted',!!n.muted);
  if(path.some(p=>p.id===n.id))el.setAttribute('aria-current',current()?.id===n.id?'true':'location');
  el.onclick=()=>select(n);return el;
 }
 function list(parent:HTMLElement,nodes:Node[],depth=0,expand?:Set<string>){
  const aux=nodes.filter(n=>n.aux);
  for(const n of nodes.filter(n=>!n.aux)){
   parent.append(makeNode(n,depth,!!expand));
   if(expand?.has(n.id)&&n.kind!=='file')list(parent,n.children,depth+1,expand);
  }
  if(aux.length){const row=document.createElement('div');row.className='reader-aux';row.style.setProperty('--depth',String(depth));for(const n of aux)row.append(makeNode(n));parent.append(row)}
 }
 function drawNav(animate:boolean){
  const levels=getLevels(path);
  const state=layout(stage.clientWidth,levels.length,current()?.kind==='file',full);
  // 只有目录列不足以表达完整路径时才显示面包屑。
  $('[data-breadcrumb]').hidden=!(stage.clientWidth<700||state.cut>0&&!state.tree);
  const signature=JSON.stringify([path.map(n=>n.id),state,Array.from(versions)]);
  if(lastLayout===signature)return;
  lastLayout=signature;
  const focused=(document.activeElement as HTMLElement)?.dataset.node;
  const before=new Map<string,DOMRect>();
  if(animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)for(const el of navigation.querySelectorAll<HTMLElement>('[data-node]'))before.set(el.dataset.node!,el.getBoundingClientRect());
  for(const el of navigation.querySelectorAll<HTMLElement>('[data-scroll-key]'))scroll.set(el.dataset.scrollKey!,el.scrollTop);
  tree.replaceChildren();columns.replaceChildren();
  tree.hidden=!state.tree;navigation.hidden=!state.tree&&!state.cols;
  if(state.tree){
   tree.dataset.scrollKey='tree';
   const project=path.find(n=>n.kind==='repo')!;
   tree.setAttribute('aria-label',project.name+' 工程树');
   const dirs=path.filter(n=>n.kind==='dir');
   list(tree,project.children,0,new Set(dirs.slice(0,Math.max(0,state.cut-1)).map(n=>n.id)));
  }
  for(const level of levels.slice(state.cut,state.cut+state.cols)){
   const col=document.createElement('section');col.className='reader-column';col.dataset.scrollKey=level.id;col.setAttribute('aria-label',level.title);
    list(col,level.items);columns.append(col);
  }
  for(const el of navigation.querySelectorAll<HTMLElement>('[data-scroll-key]'))el.scrollTop=scroll.get(el.dataset.scrollKey!)||0;
  if(focused){const el=[...navigation.querySelectorAll<HTMLElement>('[data-node]')].find(e=>e.dataset.node===focused);el?.focus({preventScroll:true})}
  if(before.size){
   for(const el of navigation.querySelectorAll<HTMLElement>('[data-node]')){
    const old=before.get(el.dataset.node!),now=el.getBoundingClientRect();
    if(!old){el.animate([{opacity:0},{opacity:1}],{duration:130});continue}
    const dx=old.x-now.x,dy=old.y-now.y;
    if(Math.abs(dx)+Math.abs(dy)>2)el.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],{duration:240,easing:'cubic-bezier(.2,.7,.3,1)'});
   }
  }
 }
 function updateToolbar(){
  const project=path.find(n=>n.kind==='repo')!;
  const crumb=$('[data-breadcrumb]');crumb.replaceChildren(button(project.name,()=>select(project)));
  for(const n of path.filter(n=>n.kind==='dir'||n.kind==='file')){const sep=document.createElement('span');sep.textContent='›';sep.setAttribute('aria-hidden','true');crumb.append(sep,button(n.name,()=>select(n)))}
  crumb.scrollLeft=crumb.scrollWidth;
  const s=snap(),repo=s?.repo||'';
  const owner=repo.split('/')[0], repos=[...new Set(snapshots.filter(x=>x.repo.startsWith(owner+'/')).map(x=>x.repo))];
  $('[data-repository]').hidden=repos.length<=1;
  $('[data-single-repository]').hidden=repos.length!==1;
  $('[data-single-repository]').textContent=project.name;
  if(typeof repository.setOptions==='function'){
   if(owner!==lastOrg){repository.setOptions(repos.map(value=>({value,label:value.split('/')[1]})),repo);lastOrg=owner}
   else if(repository.value!==repo)repository.value=repo;
   if(organization.value!==owner)organization.value=owner;
  }
  const choices=snapshots.filter(x=>x.repo===repo);
  $('[data-version]').hidden=choices.length<=1;
  $('[data-single-version]').hidden=choices.length!==1;
  $('[data-single-version]').textContent=s?.branch||'';
  if(repo!==lastRepo&&s&&typeof version.setOptions==='function'){version.setOptions(choices.map(x=>({value:x.branch,label:x.branch})),s.branch);lastRepo=repo}
  if(!s)lastRepo='';
  const link=$<HTMLAnchorElement>('[data-github]');link.hidden=!s;
  if(s)link.href='https://github.com/'+s.repo+'/'+(current()?.kind==='file'?'blob':'tree')+'/'+s.sha+(current()?.path?'/'+current()!.path!.split('/').map(encodeURIComponent).join('/'):'');
  $('[data-status]').textContent=s?s.repo+' · '+s.branch+' · '+s.sha.slice(0,7)+' · 固定快照':'公开仓库固定快照 · 原型';
 }
 function resolveLocal(p:string,relative:string){const parts=relative.startsWith('/')?[]:p.split('/').slice(0,-1);for(const part of relative.split('/')){if(part==='..')parts.pop();else if(part&&part!=='.')parts.push(part)}return parts.join('/')}
 function drawFile(){
  const n=current(),s=snap();const open=n?.kind==='file'&&!!s;
  reading.hidden=!open;reading.classList.toggle('is-full',full||stage.clientWidth<700);
  if(!open){displayed='';return}
  const sample=s!.samples[n!.path!];
  $('[data-filename]').textContent=n!.name;
  $('[data-filemeta]').textContent=n!.path+' · '+(n!.size??0).toLocaleString()+' B';
  $('[data-source]').hidden=sample?.kind!=='markdown';
  $('[data-source]').textContent=source?'预览':'源码';
  $('[data-wrap]').hidden=!sample||(!source&&sample.kind!=='source');
  $('[data-wrap]').textContent=wrap?'不换行':'换行';
  $('[data-full]').textContent=full?'退出全屏':'全屏';
  $('[data-full]').hidden=stage.clientWidth<700;
  file.classList.toggle('is-wrapped',wrap);
  const key=s!.sha+'/'+n!.path+'/'+source;
  if(key===displayed)return;
  displayed=key;file.replaceChildren();file.scrollTop=0;
  if(!sample){const p=document.createElement('p');p.className='reader-placeholder';p.textContent='目录来自真实快照；这个文件尚未收录正文。';const a=document.createElement('a');a.href='https://github.com/'+s!.repo+'/blob/'+s!.sha+'/'+n!.path!.split('/').map(encodeURIComponent).join('/');a.target='_blank';a.rel='noopener noreferrer';a.textContent='在 GitHub 阅读';file.append(p,a);return}
  if(sample.kind==='image'){const img=document.createElement('img');img.src=base+'/samples/'+sample.id+'.svg';img.alt=n!.name;file.append(img);return}
  const format=sample.kind==='markdown'&&!source?'markdown':'source';
  const template=root.querySelector<HTMLTemplateElement>('template[data-sample="'+sample.id+'"][data-format="'+format+'"]');
  if(template)file.append(template.content.cloneNode(true));
  else{const pre=document.createElement('pre');pre.textContent=sample.raw;file.append(pre)}
  if(format==='markdown'){
   for(const a of file.querySelectorAll('a')){
    const href=a.getAttribute('href')||'';
    if(href.startsWith('#'))continue;
    if(/^(https?:|mailto:)/i.test(href)){a.target='_blank';a.rel='noopener noreferrer';continue}
    if(/^[a-z]+:/i.test(href)||href.startsWith('//')){a.removeAttribute('href');continue}
    const p=resolveLocal(n!.path!,href.split('#')[0]);const target=findPath(roots,s!.repo+'/'+p).at(-1);
    if(target){a.href='#';a.onclick=e=>{e.preventDefault();select(target)}}
    else{a.href='https://github.com/'+s!.repo+'/blob/'+s!.sha+'/'+p.split('/').map(encodeURIComponent).join('/');a.target='_blank';a.rel='noopener noreferrer'}
   }
  }
 }
 function render(animate=false){updateToolbar();drawFile();drawNav(animate)}
 version.addEventListener('change',()=>{const s=snap();if(!s)return;const old=path.map(n=>n.id);versions.set(s.repo,version.value);roots=makeTree(versions);path=[];for(const id of old.reverse()){const found=findPath(roots,id);if(found.length){path=found;break}}full=false;source=false;lastLayout='';render(true)});
 function switchRepository(repo:string){
  const old=current();if(old?.repo){remembered.set(old.repo,old.id);rememberedRepos.set(old.repo.split('/')[0],old.repo)}
  path=findPath(roots,remembered.get(repo)||repo);
  if(!path.length)path=findPath(roots,repo);
  full=false;source=false;lastLayout='';render(true);
 }
 repository.addEventListener('change',()=>switchRepository(repository.value));
 organization.addEventListener('change',()=>{
  const owner=organization.value;
  const repo=rememberedRepos.get(owner)||snapshots.find(x=>x.repo.startsWith(owner+'/'))?.repo;
  if(repo)switchRepository(repo);
 });
 $('[data-reset]').onclick=()=>{const project=path.find(n=>n.kind==='repo');if(project)select(project)};
 $('[data-close]').onclick=close;
 $('[data-source]').onclick=()=>{source=!source;drawFile()};
 $('[data-wrap]').onclick=()=>{wrap=!wrap;drawFile()};
 $('[data-full]').onclick=()=>{full=!full;render(true)};
 root.addEventListener('keydown',e=>{if(e.key==='Escape'){if(full){full=false;render(true)}else close()}});
 new ResizeObserver(()=>{const width=stage.clientWidth;if(width===lastWidth)return;lastWidth=width;drawFile();drawNav(true)}).observe(stage);
 customElements.whenDefined('ann-select').then(()=>render(false));
 render(false);
}
