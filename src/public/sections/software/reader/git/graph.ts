import type { Branch, Commit } from '@annouimo-web/reader';
import { layoutGraph } from './graph-layout';

const ns='http://www.w3.org/2000/svg';
const x=(lane:number)=>12+lane*17;
const colors=['var(--ann-accent)','var(--reader-modified)','var(--ann-muted)','var(--reader-added)','var(--reader-deleted)'];
const tone=(lane:number)=>colors[lane%colors.length];
function svgElement(name:string,attrs:Record<string,string|number>){
  const e=document.createElementNS(ns,name);
  for(const [key,value] of Object.entries(attrs)) e.setAttribute(key,String(value));
  return e;
}
const short=(sha:string)=>sha.slice(0,7);
const observers=new WeakMap<HTMLElement,ResizeObserver>();

// 根据 graph-layout 的计算结果绘制 SVG 连线，提交文字使用 HTML 按钮。
// 阅读中的提交用实心圆，基准用外圈；选中状态不改变实际阅读版本。
// 重绘后恢复滚动位置及原先的焦点。
export function renderCommitGraph(container:HTMLElement, commits:readonly Commit[], branches:readonly Branch[],
  state:{selected:string;reading:string;baseline?:string}, select:(sha:string)=>void, setBaseline?:(sha:string)=>void) {
  const {rows,lanes}=layoutGraph(commits);
  const scroll=container.scrollTop, scrollX=container.scrollLeft;
  const focused=(document.activeElement as HTMLElement)?.dataset.commit;
  const graph=document.createElement('div');
  graph.className='git-graph';
  const width=x(lanes-1)+12;
  graph.style.setProperty('--git-rail',width+'px');
  graph.style.minWidth=(width+165)+'px';
  const svg=svgElement('svg',{width,'aria-hidden':'true'});
  const buttons:HTMLButtonElement[]=[];
  let day='';
  let gridRow=0;
  const known=new Map(commits.map(c=>[c.sha,c]));
  function ancestors(start?:string){
    const seen=new Set<string>(),pending=start?[start]:[];
    while(pending.length){const sha=pending.pop()!;if(seen.has(sha))continue;seen.add(sha);pending.push(...(known.get(sha)?.parents??[]));}
    return seen;
  }
  const before=ancestors(state.baseline),after=ancestors(state.reading);
  // 未加载的历史不能据此断言比较范围；只有已证明基准是祖先时才突出该范围。
  const range=state.baseline&&after.has(state.baseline)?new Set([...after].filter(sha=>!before.has(sha))):new Set<string>();
  for(const row of rows){
    const c=row.commit;
    const dateKey=c.date&&Number.isFinite(Date.parse(c.date))?new Date(c.date).toLocaleDateString():'';
    if(dateKey&&dateKey!==day){day=dateKey;const heading=document.createElement('div');heading.className='git-date';heading.textContent=day;heading.style.gridRow=String(++gridRow);graph.append(heading);}
    gridRow++;
    const button=document.createElement('button');button.type='button';button.className='git-commit';
    button.style.gridRow=String(gridRow);buttons.push(button);if(range.has(c.sha))button.dataset.inRange='';button.dataset.commit=c.sha;
    button.setAttribute('aria-pressed',String(c.sha===state.selected));
    const title=document.createElement('span');title.className='git-commit-title';title.textContent=c.message.split('\n')[0]||short(c.sha);
    const meta=document.createElement('span');meta.className='git-commit-meta';
    const label=(text:string,cls='')=>{const span=document.createElement('span');span.textContent=text;span.className=cls;span.title=text;meta.append(span);};
    const date=c.date&&Number.isFinite(Date.parse(c.date))?new Date(c.date).toLocaleString(undefined,{hour:'2-digit',minute:'2-digit'}):'';
    label(short(c.sha)+(date?' · '+date:''));
    for(const branch of branches.filter(branch=>branch.commit===c.sha))label(branch.name,'git-ref');
    if(c.sha===state.reading)label('阅读中','git-current');
    if(c.sha===state.baseline)label('上次已读','git-base');
    if(row.edges.some(edge=>edge.missing))label('…','git-boundary');
    button.title=[c.sha,c.message,c.author,c.date,row.edges.some(edge=>edge.missing)?'部分父提交尚未加载':undefined].filter(Boolean).join('\n');
    button.append(title,meta);button.onclick=()=>select(c.sha);graph.append(button);
    if(setBaseline){
      const actions=document.createElement('details');actions.className='git-commit-actions';actions.style.gridRow=String(gridRow);
      const trigger=document.createElement('summary');trigger.textContent='⋯';trigger.setAttribute('aria-label','提交操作');
      const items=document.createElement('div');items.className='ann-menu';
      const base=document.createElement('button');base.type='button';base.textContent='设为已读基准';base.onclick=()=>setBaseline(c.sha);
      const copy=document.createElement('button');copy.type='button';copy.textContent='复制 SHA';copy.onclick=async()=>{try{await navigator.clipboard.writeText(c.sha);actions.open=false;}catch{copy.textContent='复制失败';}};
      items.append(base,copy);actions.append(trigger,items);graph.append(actions);
    }
  }
  graph.append(svg);container.replaceChildren(graph);container.scrollTop=scroll;container.scrollLeft=scrollX;
  function drawRail(){
    if(!graph.isConnected||!graph.clientHeight)return;
    const height=graph.clientHeight;
    svg.setAttribute('height',String(height));svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.replaceChildren();
    const line=(d:string,lane:number,attrs:Record<string,string|number>={})=>svg.append(svgElement('path',{d,stroke:tone(lane),fill:'none','stroke-width':1.5,...attrs}));
    for(const [i,row] of rows.entries()){
      const top= i===0?0:buttons[i-1].offsetTop+buttons[i-1].offsetHeight;
      const middle=buttons[i].offsetTop+buttons[i].offsetHeight/2;
      const bottom=buttons[i].offsetTop+buttons[i].offsetHeight;
      for(const lane of row.continuing)line('M'+x(lane)+' '+top+'V'+bottom,lane);
      if(row.incoming)line('M'+x(row.lane)+' '+top+'V'+middle,row.lane);
      for(const edge of row.edges){
        const from=x(edge.from),to=x(edge.to);
        const d=from===to?'M'+from+' '+middle+'V'+bottom:'M'+from+' '+middle+'C'+from+' '+(middle+8)+' '+to+' '+(bottom-8)+' '+to+' '+bottom;
        line(d,edge.to,{'data-from':row.commit.sha,'data-parent':edge.parent,...(edge.missing?{'stroke-dasharray':'3 3','data-boundary':'true'}:{})});
      }
      const c=row.commit;
      svg.append(svgElement('circle',{cx:x(row.lane),cy:middle,r:c.sha===state.reading?5:4,fill:c.sha===state.reading||range.has(c.sha)?tone(row.lane):'var(--ann-paper)',stroke:tone(row.lane),'stroke-width':1.5}));
      if(c.sha===state.baseline)svg.append(svgElement('circle',{cx:x(row.lane),cy:middle,r:8,fill:'none',stroke:'var(--reader-modified)','stroke-width':1.4}));
    }
  }
  observers.get(container)?.disconnect();
  const observer=new ResizeObserver(drawRail);observer.observe(graph);observers.set(container,observer);drawRail();
  if(focused)[...container.querySelectorAll<HTMLElement>('[data-commit]')].find(el=>el.dataset.commit===focused)?.focus({preventScroll:true});
}
