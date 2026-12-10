import type { Branch, Commit } from '@annouimo-web/reader';
import { layoutGraph } from './graph-layout';

const ns='http://www.w3.org/2000/svg';
const rowHeight=72;
const x=(lane:number)=>12+lane*17;
const colors=['var(--ann-accent)','var(--reader-modified)','var(--ann-muted)','var(--reader-added)','var(--reader-deleted)'];
const tone=(lane:number)=>colors[lane%colors.length];
function svgElement(name:string,attrs:Record<string,string|number>){
  const e=document.createElementNS(ns,name);
  for(const [key,value] of Object.entries(attrs)) e.setAttribute(key,String(value));
  return e;
}
const short=(sha:string)=>sha.slice(0,7);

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
  const svg=svgElement('svg',{width,height:rowHeight*rows.length,viewBox:'0 0 '+width+' '+rowHeight*rows.length,'aria-hidden':'true'});
  const line=(d:string,lane:number,attrs:Record<string,string|number>={})=>svg.append(svgElement('path',{d,stroke:tone(lane),fill:'none','stroke-width':1.6,...attrs}));
  for(const [i,row] of rows.entries()){
    const top=i*rowHeight, middle=top+rowHeight/2, bottom=top+rowHeight;
    for(const lane of row.continuing)line('M'+x(lane)+' '+top+'V'+bottom,lane);
    if(row.incoming)line('M'+x(row.lane)+' '+top+'V'+middle,row.lane);
    for(const edge of row.edges){
      const from=x(edge.from),to=x(edge.to);
      const d=from===to?'M'+from+' '+middle+'V'+bottom:
        'M'+from+' '+middle+'C'+from+' '+(middle+10)+' '+to+' '+(bottom-10)+' '+to+' '+bottom;
      line(d,edge.to,{'data-from':row.commit.sha,'data-parent':edge.parent,...(edge.missing?{'stroke-dasharray':'3 3','data-boundary':'true'}:{})});
    }
  }
  for(const [i,row] of rows.entries()){
    const c=row.commit, middle=i*rowHeight+rowHeight/2;
    svg.append(svgElement('circle',{cx:x(row.lane),cy:middle,r:c.sha===state.reading?5.3:4,fill:c.sha===state.reading?tone(row.lane):'var(--ann-paper)',stroke:tone(row.lane),'stroke-width':1.7}));
    if(c.sha===state.baseline)svg.append(svgElement('circle',{cx:x(row.lane),cy:middle,r:8,fill:'none',stroke:'var(--reader-modified)','stroke-width':1.4}));
    const button=document.createElement('button');button.type='button';button.className='git-commit';
    button.style.gridRow=String(i+1);button.dataset.commit=c.sha;
    button.setAttribute('aria-pressed',String(c.sha===state.selected));
    const title=document.createElement('span');title.className='git-commit-title';title.textContent=c.message.split('\n')[0]||short(c.sha);
    const meta=document.createElement('span');meta.className='git-commit-meta';
    const label=(text:string,cls='')=>{const span=document.createElement('span');span.textContent=text;span.className=cls;span.title=text;meta.append(span);};
    const date=c.date&&Number.isFinite(Date.parse(c.date))?new Date(c.date).toLocaleString(undefined,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
    label(short(c.sha)+(date?' · '+date:''));
    for(const branch of branches.filter(branch=>branch.commit===c.sha))label(branch.name,'git-ref');
    if(c.sha===state.reading)label('阅读中','git-current');
    if(c.sha===state.baseline)label('基准','git-base');
    if(row.edges.some(edge=>edge.missing))label('…','git-boundary');
    button.title=[c.sha,c.message,c.author,c.date,row.edges.some(edge=>edge.missing)?'部分父提交尚未加载':undefined].filter(Boolean).join('\n');
    button.append(title,meta);button.onclick=()=>select(c.sha);graph.append(button);
    if(setBaseline){
      const actions=document.createElement('details');actions.className='git-commit-actions';actions.style.gridRow=String(i+1);
      const trigger=document.createElement('summary');trigger.textContent='⋯';trigger.setAttribute('aria-label','提交操作');
      const items=document.createElement('div');
      const base=document.createElement('button');base.type='button';base.textContent='设为基准';base.onclick=()=>setBaseline(c.sha);
      const copy=document.createElement('button');copy.type='button';copy.textContent='复制 SHA';copy.onclick=async()=>{try{await navigator.clipboard.writeText(c.sha);actions.open=false;}catch{copy.textContent='复制失败';}};
      items.append(base,copy);actions.append(trigger,items);graph.append(actions);
    }
  }
  graph.append(svg);container.replaceChildren(graph);container.scrollTop=scroll;container.scrollLeft=scrollX;
  if(focused)[...container.querySelectorAll<HTMLElement>('[data-commit]')].find(el=>el.dataset.commit===focused)?.focus({preventScroll:true});
}
