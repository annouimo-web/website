import { getLevels, layout, type Node } from './model';

const icons:Record<string,string>={
 org:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M3 14V2h10v12M1 14h14M6 5h1m2 0h1M6 8h1m2 0h1M7 14v-3h2v3"/></svg>',
 repo:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M3 2h10v12H4a2 2 0 0 1-2-2V4a2 2 0 0 1 1-2ZM3 11h10M5 5h5"/></svg>',
 dir:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M1.5 4h5l2 2h6v7H1.5z" stroke-linejoin="round"/></svg>',
 file:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M4 1.5h5l4 4v9H4zM9 2v4h4M6 9h5M6 11h4"/></svg>'
};

type View = { path: Node[]; reading: boolean; full: boolean; version?: string; animate: boolean };

/** The compressed tree and columns always reflect the same selected path. */
export function mountNavigation(root: HTMLElement, select: (node: Node) => void) {
 const $ = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
 const stage = $('[data-stage]'), navigation = $('[data-navigation]'), tree = $('[data-tree]'), columns = $('[data-columns]');
 const scroll = new Map<string, number>();
 let path: Node[] = [];
 let lastLayout = '';
 function makeNode(n:Node,depth=0,compressed=false){
  const el=$<HTMLTemplateElement>('[data-node-template]').content.firstElementChild!.cloneNode(true) as HTMLButtonElement;
  el.dataset.node=n.id;el.title=n.name;el.style.setProperty('--depth',String(depth));
  el.querySelector('[data-icon]')!.innerHTML=icons[n.kind];
  el.querySelector('[data-name]')!.textContent=n.name;
  el.querySelector('[data-arrow]')!.textContent=n.kind==='file'?'':compressed&&path.some(p=>p.id===n.id)?'⌄':'›';
  el.classList.toggle('is-muted',!!n.muted);
  if(path.some(p=>p.id===n.id))el.setAttribute('aria-current',path.at(-1)?.id===n.id?'true':'location');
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
 return ({ path: visiblePath, reading, full, version, animate }: View) => {
  path = visiblePath;
  const levels=getLevels(path);
  const state=layout(stage.clientWidth,levels.length,reading,full);
  // 只有目录列不足以表达完整路径时才显示面包屑。
  $('[data-breadcrumb]').hidden=!(stage.clientWidth<700||state.cut>0&&!state.tree);
  const signature=JSON.stringify([path.map(n=>n.id),state,version]);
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
}
