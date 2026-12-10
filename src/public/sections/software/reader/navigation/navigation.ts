import { getLevels, layout, nodeName, type Node } from './model';

import { iconKind, nodeIcon } from './icons';

import type { SemanticChange } from './semantic';
import type { LineCounts } from '../reading/content';
import type { ChangeKind, ChangeCounts, NodeMark } from '../git/comparison';
const names: Record<ChangeKind,string> = {A:'新增',M:'修改',D:'删除'};
const signs: Record<ChangeKind,string> = {A:'+',M:'~',D:'−'};
const tones: Record<ChangeKind,string> = {A:'change-added',M:'change-modified',D:'change-deleted'};
export function changeCountsElement(counts: ChangeCounts) {
 const group=document.createElement('span');group.className='reader-change-counts';
 const description:string[]=[];
 for(const kind of ['A','M','D'] as const) {
  if(!counts[kind])continue;
  const label=document.createElement('span');label.dataset.change=kind;label.className=tones[kind];label.textContent=signs[kind]+counts[kind];
  group.append(label);description.push(names[kind]+' '+counts[kind]+' 个文件');
 }
 group.setAttribute('aria-label',description.join('，'));group.title=description.join('，');
 return group;
}
type View = { path: Node[]; reading: boolean; full: boolean; version?: string; animate: boolean; marks?: ReadonlyMap<string, NodeMark>; semanticChanges?:ReadonlyMap<string,SemanticChange>; lineCounts?:ReadonlyMap<string,LineCounts> };

// 树和目录列根据同一条选中路径生成；宽度或版本改变时重新布局。
// 重绘时保留各列的滚动位置和焦点，并用位置动画帮助理解布局变化。
export function mountNavigation(root: HTMLElement, select: (node: Node) => void) {
 const $ = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
 const stage = $('[data-stage]'), navigation = $('[data-navigation]'), tree = $('[data-tree]'), columns = $('[data-columns]');
 const scroll = new Map<string, number>();
 let path: Node[] = [];
 let lastLayout = '';
 let marks: ReadonlyMap<string, NodeMark> | undefined;
 let semanticChanges:View['semanticChanges'],lineCounts:View['lineCounts'];
 // 目录已经展开时，不再重复显示它所包含的文件变更。
 let expanded = new Set<string>();
 function makeNode(n:Node,depth=0,compressed=false){
  const el=$<HTMLTemplateElement>('[data-node-template]').content.firstElementChild!.cloneNode(true) as HTMLButtonElement;
  el.dataset.node=n.id;el.title=[n.name,n.semantic?.name,n.semantic?.method].filter(Boolean).join(' · ');el.style.setProperty('--depth',String(depth));
  el.dataset.iconKind=iconKind(n);
  el.querySelector('[data-icon]')!.innerHTML=nodeIcon(n);
  el.querySelector('[data-name]')!.textContent=nodeName(n);
  const method=el.querySelector<HTMLElement>('[data-method]')!;
  method.textContent=n.semantic?.method??'';method.hidden=!n.semantic?.method;
  if(n.missing){
   el.dataset.missing='';
   const label=document.createElement('span');label.className='reader-missing-label';label.textContent='不存在';
   el.querySelector('[data-label]')!.append(label);
   el.title+=' · 路径不存在';el.setAttribute('aria-label',el.title);
  }
 const mark = n.missing || expanded.has(n.id) ? undefined : nodeMark(n);
  if (typeof mark==='string') {
   el.dataset.change=mark;el.classList.add(tones[mark]);
   const label=document.createElement('span');label.className='reader-change-mark';label.textContent=mark;
   el.title+=' · '+names[mark];el.setAttribute('aria-label',el.title);
   el.insertBefore(label,el.querySelector('[data-arrow]'));
  } else if (mark) {
   el.dataset.changedDir='';
   const kinds=(['A','M','D'] as const).filter(kind=>mark[kind]>0);
   if(kinds.length===1){el.dataset.dirChange=kinds[0];el.classList.add(tones[kinds[0]]);}
   const group=changeCountsElement(mark);
   el.title+=' · '+group.title;
   el.setAttribute('aria-label',el.title);
   el.insertBefore(group,el.querySelector('[data-arrow]'));
  }
  const semantic=n.path===undefined?undefined:semanticChanges?.get(n.path);
  if(semantic){
    const tag=document.createElement('span');tag.className='reader-semantic-mark';tag.textContent='语义';
    const describe=(value:SemanticChange['before'])=>value?[value.name,value.method,value.leaf?'末端目录':''].filter(Boolean).join(' · ')||'已登记':'未登记';
    tag.title='此前：'+describe(semantic.before)+'\n当前：'+describe(semantic.after);
    el.title+='\n'+tag.title;el.insertBefore(tag,el.querySelector('[data-arrow]'));
  }
  const counts=n.path===undefined?undefined:lineCounts?.get(n.path);
  if(counts){
    const group=document.createElement('span');group.className='reader-change-counts reader-line-counts';
    for(const [number,kind,sign] of [[counts.added,'added','+'],[counts.removed,'deleted','−']] as const){
      const label=document.createElement('span');label.className='change-'+kind;label.textContent=sign+number;group.append(label);
    }
    group.title='新增 '+counts.added+' 行，删除 '+counts.removed+' 行';
    el.title+=' · '+group.title;el.insertBefore(group,el.querySelector('[data-arrow]'));
  }
  el.querySelector('[data-arrow]')!.textContent=n.kind==='file'?'':compressed&&path.some(p=>p.id===n.id)?'⌄':'›';
  if(path.some(p=>p.id===n.id))el.setAttribute('aria-current',path.at(-1)?.id===n.id?'true':'location');
  el.onclick=()=>select(n);return el;
 }
 function nodeMark(n:Node){return marks?.get(n.id)??n.aliases?.map(id=>marks?.get(id)).find(Boolean);}
 // 不额外保存展开状态。选中路径、已登记语义和实际变化优先于默认外围分类。
 function compact(n:Node){
   if(!n.aux||n.semantic||path.some(p=>p.id===n.id)||nodeMark(n))return false;
   if(n.path!==undefined&&semanticChanges){
     const prefix=n.path+'/';
     if(semanticChanges.has(n.path)||n.kind==='dir'&&[...semanticChanges.keys()].some(p=>p.startsWith(prefix)))return false;
   }
   return true;
 }
 function list(parent:HTMLElement,nodes:Node[],depth=0,expand?:Set<string>){
  const aux=nodes.filter(compact);
  for(const n of nodes.filter(n=>!compact(n))){
   parent.append(makeNode(n,depth,!!expand));
   if(expand?.has(n.id)&&n.kind!=='file')list(parent,n.children,depth+1,expand);
  }
  if(aux.length){const row=document.createElement('div');row.className='reader-aux';row.style.setProperty('--depth',String(depth));for(const n of aux)row.append(makeNode(n));parent.append(row)}
 }
 return ({ path: visiblePath, reading, full, version, animate, marks: nextMarks,semanticChanges:nextSemantic,lineCounts:nextLines }: View) => {
  marks = nextMarks;semanticChanges=nextSemantic;lineCounts=nextLines;
  navigation.toggleAttribute('data-comparing',!!marks);
  path = visiblePath;
  const levels=getLevels(path);
  const state=layout(stage.clientWidth,levels.length,reading,full);
  const signature=JSON.stringify([path.map(n=>n.id),state,version]);
  if(lastLayout===signature)return;
  lastLayout=signature;
  const focused=(document.activeElement as HTMLElement)?.dataset.node;
  const before=new Map<string,DOMRect>();
  if(animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)for(const el of navigation.querySelectorAll<HTMLElement>('[data-node]'))before.set(el.dataset.node!,el.getBoundingClientRect());
  for(const el of navigation.querySelectorAll<HTMLElement>('[data-scroll-key]'))scroll.set(el.dataset.scrollKey!,el.scrollTop);
  tree.replaceChildren();columns.replaceChildren();
  tree.hidden=!state.tree;navigation.hidden=!state.tree&&!state.cols;
  // 同时检查树和目录列：折叠的目录显示内部变更统计，展开后由可见子节点承担提示。
  const dirs=path.filter(n=>n.kind==='dir');
  const treeExpanded=new Set(dirs.slice(0,Math.max(0,state.cut-1)).map(n=>n.id));
  expanded=new Set([...levels.slice(state.cut,state.cut+state.cols).map(level=>level.id),
    ...(state.tree?treeExpanded:[])]);
  if(state.tree){
   tree.dataset.scrollKey='tree';
   const project=path.find(n=>n.kind==='repo')!;
   tree.setAttribute('aria-label',nodeName(project)+' 工程树');
   list(tree,project.children,0,treeExpanded);
  }
  for(const level of levels.slice(state.cut,state.cut+state.cols)){
   const col=document.createElement('section');col.className='reader-column';col.dataset.scrollKey=level.id;col.setAttribute('aria-label',level.title);
    // 窄屏只显示当前目录列；移除顶栏路径后，需要在目录内返回上级。
    if(state.cut>0&&!state.tree&&level.id===levels[state.cut]?.id){
      const parent=path.find(n=>n.id===levels[state.cut-1]?.id);
      if(parent){
        const back=document.createElement('button');back.type='button';back.className='reader-node';
        back.textContent='‹ 上一级';back.onclick=()=>select(parent);col.append(back);
      }
    }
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
