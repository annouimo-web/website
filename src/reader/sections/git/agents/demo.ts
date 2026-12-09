import { compare, type Snapshot, type TreeEntry } from '@annouimo-web/reader';
import { makeTree, findPath, type Node } from '../../agents/model';
import { mountNavigation, changeCountsElement, type ChangeCounts, type ChangeKind, type NodeMark } from '../../agents/navigation';
import { FileView, fileKind } from '../../agents/content';
import type { AnnSelect } from '../../../../shared/design/controls/agents/select';

// Only this design route uses synthetic data. No network or persistent settings.
const repo = 'demo/reader';
type Commit = { id:string; message:string; time:string; parents:string[]; lane:number; files:Record<string,string> };
const files = (revision:number, diagnostic=false): Record<string,string> => ({
  'README.md': '# Reader\n\n轻量工程阅读器。\n\n' + (revision >= 2 ? '支持固定版本阅读与比较。\n' : '支持目录浏览。\n') + '\n[Core](src/index.ts)',
  'src/index.ts': 'export function open(commit: string) {\n' + (revision >= 2 ? '  return snapshot(commit);\n' : '  return fetchRepository();\n') + '}\n',
  'src/cache.ts': revision >= 3 ? 'export const limit = 32 * 1024 * 1024;\n' : 'export const limit = 16 * 1024 * 1024;\n',
  'docs/agents/notes.md': '# Working notes\n\n' + (revision >= 3 ? '完成缓存优化。' : '待验证缓存。'),
  'package.json': '{\n  "name": "reader"\n}\n',
  ...(revision < 2 ? {'src/legacy.ts':'export const legacy = true;\n'} : {}),
  ...(diagnostic ? {'src/diagnostics.ts':'export const diagnostics = true;\n'} : {}),
});
const commits: Commit[] = [
  {id:'d900001',message:'完善缓存与文件呈现',time:'16:42',parents:['d800001'],lane:0,files:files(3,true)},
  {id:'d800001',message:'合并 diagnostics 分支',time:'16:10',parents:['d600001','f700001'],lane:0,files:files(2,true)},
  {id:'f700001',message:'增加诊断入口',time:'15:58',parents:['f500001'],lane:1,files:files(2,true)},
  {id:'d600001',message:'接入固定版本阅读',time:'15:20',parents:['d400001'],lane:0,files:files(2)},
  {id:'f500001',message:'尝试诊断模块',time:'14:52',parents:['d400001'],lane:1,files:files(1,true)},
  {id:'m300001',message:'更新稳定版本说明',time:'12:10',parents:['m100001'],lane:2,files:{...files(1),'README.md':'# Reader\n\n稳定版。\n'}},
  {id:'d400001',message:'整理目录与阅读接口',time:'11:30',parents:['m100001'],lane:0,files:files(1)},
  {id:'m100001',message:'建立工程基线',time:'10:15',parents:[],lane:0,files:files(0)},
];
const refs: Record<string,string> = {dev:'d900001',main:'m300001','feature/diagnostics':'f700001'};
const byId = (id:string) => commits.find(c=>c.id===id)!;
const encoder = new TextEncoder();
const objectIds = new Map<string,string>();
function sha(value:string) { if(!objectIds.has(value))objectIds.set(value,String(objectIds.size+1).padStart(40,'0'));return objectIds.get(value)!; }
function snapshot(id:string): Snapshot {
  const commit=byId(id), entries=new Map<string,TreeEntry>();
  for(const [path,text] of Object.entries(commit.files)){
    const parts=path.split('/');
    for(let i=1;i<parts.length;i++){
      const dir=parts.slice(0,i).join('/');
      entries.set(dir,{path:dir,type:'tree',mode:'040000',sha:sha(dir)});
    }
    entries.set(path,{path,type:'blob',mode:'100644',sha:sha(text),size:encoder.encode(text).length});
  }
  return {repository:repo,commit:id.padEnd(40,'0'),entries:[...entries.values()],readFile:async path=>{
    if(!Object.hasOwn(commit.files,path))throw Error('模拟版本中无此文件');
    return encoder.encode(commit.files[path]);
  }};
}
const ns='http://www.w3.org/2000/svg';
function svgElement(name:string,attrs:Record<string,string|number>){const e=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;}
const rowHeight=44;
const railWidth=12+Math.max(...commits.map(c=>c.lane))*17+12;
const x=(lane:number)=>12+lane*17;
const y=(index:number)=>rowHeight*index+rowHeight/2;
const laneColors=['var(--ann-accent)','light-dark(#936919,#e5ba69)','var(--ann-muted)'];

export function mountGitDemo(root:HTMLElement){
  const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
  const stage=$('[data-stage]'), panel=$('[data-git-panel]'), reading=$('[data-reading]'), file=$('[data-file]');
  const branch=$<AnnSelect>('#demo-branch');
  let tracked='dev', selected=refs.dev, current=refs.dev;
  const baselines:Record<string,string>={dev:'d400001',main:'m100001','feature/diagnostics':'d400001'};
  let comparison:string|undefined, compareKind:'baseline'|'temporary'='baseline';
  let path='src/index.ts', roots:Node[]=[], chosen:Node[]=[], source=false, full=false, wrap=true, showDiff=true;
  let displayed='', graphSignature='', lastStageWidth=-1;
  const view=new FileView(file, target=>selectPath(target));
  const navigation=mountNavigation(root,node=>selectPath(node.path??''));
  function selectPath(target:string){
    if(!findPath(roots,target?repo+'/'+target:repo).length)return false;
    path=target;source=false;showDiff=true;full=false;render();return true;
  }
  function setPanel(open:boolean){panel.hidden=!open;$('[data-git-toggle]').setAttribute('aria-expanded',String(open));}
  function graph(){
    const signature=JSON.stringify([selected,current,tracked,baselines[tracked]]);
    if(signature===graphSignature)return;
    const container=$('[data-git-history]'), scroll=container.scrollTop;
    const graphElement=document.createElement('div');graphElement.className='git-graph';
    graphElement.style.setProperty('--git-rail',railWidth+'px');
    const svg=svgElement('svg',{width:railWidth,height:rowHeight*commits.length,viewBox:'0 0 '+railWidth+' '+rowHeight*commits.length,'aria-hidden':'true'});
    for(const [i,c] of commits.entries())for(const p of c.parents){
      const j=commits.findIndex(v=>v.id===p), parent=commits[j];
      const a=x(c.lane),b=x(parent.lane),start=y(i),end=y(j);
      // Fork at the merge row, or join at the parent row. Long edges stay in their own lane.
      const bend=16, secondParent=c.parents.indexOf(p)>0;
      const d=a===b?'M'+a+' '+start+'V'+end:secondParent
        ? 'M'+a+' '+start+' C'+a+' '+(start+8)+' '+b+' '+(start+8)+' '+b+' '+(start+bend)+'V'+end
        : 'M'+a+' '+start+'V'+(end-bend)+' C'+a+' '+(end-8)+' '+b+' '+(end-8)+' '+b+' '+end;
      svg.append(svgElement('path',{d,stroke:laneColors[secondParent?parent.lane:c.lane],fill:'none','stroke-width':1.6}));
    }
    for(const [i,c] of commits.entries()){
      svg.append(svgElement('circle',{cx:x(c.lane),cy:y(i),r:c.id===current?5.3:4,fill:c.id===current?laneColors[0]:'var(--ann-paper)',stroke:laneColors[c.lane],'stroke-width':1.7}));
      if(c.id===baselines[tracked])svg.append(svgElement('circle',{cx:x(c.lane),cy:y(i),r:8,fill:'none',stroke:laneColors[1],'stroke-width':1.4}));
      const button=document.createElement('button');button.type='button';button.className='git-commit';button.style.gridRow=String(i+1);button.dataset.commit=c.id;button.setAttribute('aria-pressed',String(c.id===selected));
      const title=document.createElement('span');title.className='git-commit-title';title.textContent=c.message;
      const meta=document.createElement('span');meta.className='git-commit-meta';
      const label=(text:string,cls='')=>{const span=document.createElement('span');span.textContent=text;span.className=cls;if(cls==='git-ref')span.title=text;meta.append(span);};
      label(c.id+' · '+c.time);
      for(const [name,id] of Object.entries(refs))if(id===c.id)label(name,'git-ref');
      if(c.id===current)label('阅读中','git-current');
      if(c.id===baselines[tracked])label('基准','git-base');
      button.append(title,meta);button.onclick=()=>{selected=c.id;renderPanel();graph();container.querySelector<HTMLElement>('[data-commit="'+c.id+'"]')?.focus({preventScroll:true});};graphElement.append(button);
    }
    graphElement.append(svg);container.replaceChildren(graphElement);container.scrollTop=scroll;
    graphSignature=signature;
  }
  function renderPanel(){
    $('[data-git-selected]').textContent=selected;
    $('[data-git-base-label]').textContent=baselines[tracked];
    $('[data-git-reading-label]').textContent=current;
    $('[data-git-compare-label]').textContent=comparison?(compareKind==='temporary'?'临时比较 · ':'基准比较 · ')+comparison+' → '+current:'未进入比较';
    $('[data-demo-tracked]').textContent=tracked;
    $<HTMLButtonElement>('[data-git-read]').disabled=selected===current;
    $<HTMLButtonElement>('[data-git-baseline]').disabled=selected===baselines[tracked];
    $<HTMLButtonElement>('[data-git-temp]').disabled=selected===current;
    $('[data-git-compare]').textContent=comparison?'退出比较':'比较基准与当前';
  }
  function render(){
    lastStageWidth=stage.clientWidth;
    const currentSnapshot=snapshot(current), before=comparison?snapshot(comparison):undefined;
    const changes=before?compare(before,currentSnapshot):[];
    const marks=new Map<string,NodeMark>(), counts=new Map<string,ChangeCounts>();
    const totals:ChangeCounts={A:0,M:0,D:0};
    const entries=new Map(currentSnapshot.entries.map(e=>[e.path,e]));
    for(const change of changes){
      if(change.before&&!change.after)entries.set(change.path,change.before);
      if(change.before?.type==='tree'||change.after?.type==='tree')continue;
      const kind:ChangeKind=({added:'A',modified:'M',deleted:'D'} as const)[change.type];
      marks.set(repo+'/'+change.path,kind);totals[kind]++;
      const parts=change.path.split('/');
      for(let i=1;i<parts.length;i++){
        const key=repo+'/'+parts.slice(0,i).join('/');
        const count=counts.get(key)??{A:0,M:0,D:0};
        count[kind]++;counts.set(key,count);
      }
    }
    for(const [id,count] of counts)marks.set(id,count);
    const summary=$('[data-git-summary]');
    summary.hidden=!before;summary.replaceChildren(changeCountsElement(totals));
    roots=makeTree(repo,{...currentSnapshot,entries:[...entries.values()]});
    while(!(chosen=findPath(roots,path?repo+'/'+path:repo)).length&&path)path=path.includes('/')?path.slice(0,path.lastIndexOf('/')):'';
    const node=chosen.at(-1), isFile=node?.kind==='file';
    const difference=changes.find(c=>c.path===path);
    const deleted=!!difference&&!difference.after;
    const useDiff=!!before&&!!difference&&(showDiff||deleted);
    reading.hidden=!isFile;reading.classList.toggle('is-full',full||stage.clientWidth<700);
    if(isFile){
      $('[data-filename]').textContent=node.name;
      $('[data-filemeta]').textContent=path+' · '+(useDiff?comparison+' → '+current:current);
      $('[data-diff]').hidden=!difference||deleted;
      $('[data-diff]').textContent=useDiff?'正文':'差异';
      $('[data-source]').hidden=fileKind(path)!=='markdown'||useDiff;
      $('[data-source]').textContent=source?'预览':'源码';
      $('[data-wrap]').hidden=fileKind(path)==='image';
      $('[data-wrap]').textContent=wrap?'不换行':'换行';
      $('[data-full]').hidden=stage.clientWidth<700;
      $('[data-full]').textContent=full?'退出全屏':'全屏';
      file.classList.toggle('is-wrapped',wrap);
      const key=JSON.stringify([current,path,useDiff?comparison:null,source]);
      if(key!==displayed){displayed=key;void view.show(currentSnapshot,path,source,useDiff?{baseline:before!,change:difference!}:undefined);}
    }else if(displayed){displayed='';view.clear();}
    navigation({path:chosen,reading:isFile,full,version:current+':'+(comparison??''),animate:false,marks:before?marks:undefined});
    const crumb=$('[data-breadcrumb]');crumb.replaceChildren();
    for(const n of chosen.filter(n=>n.kind!=='org')){const b=document.createElement('button');b.type='button';b.textContent=n.name;b.onclick=()=>selectPath(n.path??'');crumb.append(b);}
    $('[data-status]').textContent=repo+' · '+tracked+' · '+current;
    $('[data-notice]').textContent=comparison?'比较 '+comparison+' → '+current+' · '+changes.filter(c=>c.before?.type!=='tree'&&c.after?.type!=='tree').length+' 个文件':'模拟提交与内容，不访问 GitHub API';
    $('[data-demo-exit]').hidden=!comparison;
    renderPanel();graph();
  }
  function read(id:string){current=id;source=false;showDiff=true;render();}
  $('[data-git-read]').onclick=()=>read(selected);
  $('[data-git-tip]').onclick=()=>{selected=refs[tracked];read(selected);};
  $('[data-git-baseline]').onclick=()=>{baselines[tracked]=selected;renderPanel();graph();};
  $('[data-git-temp]').onclick=()=>{comparison=selected;compareKind='temporary';showDiff=true;render();};
  $('[data-git-compare]').onclick=()=>{comparison=comparison?undefined:baselines[tracked];compareKind='baseline';showDiff=true;render();};
  $('[data-demo-exit]').onclick=()=>{comparison=undefined;render();};
  branch.addEventListener('change',()=>{if(!Object.hasOwn(refs,branch.value))return;tracked=branch.value;renderPanel();graph();});
  $('[data-git-toggle]').onclick=()=>setPanel(panel.hidden);
  $('[data-git-close]').onclick=()=>setPanel(false);
  $('[data-close]').onclick=()=>selectPath(path.includes('/')?path.slice(0,path.lastIndexOf('/')):'');
  $('[data-diff]').onclick=()=>{showDiff=!showDiff;render();};
  $('[data-source]').onclick=()=>{source=!source;render();};
  $('[data-wrap]').onclick=()=>{wrap=!wrap;render();};
  $('[data-full]').onclick=()=>{full=!full;render();};
  root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)setPanel(false);});
  new ResizeObserver(()=>{
    const width=stage.clientWidth;
    if(width===lastStageWidth)return;
    lastStageWidth=width;
    render();
  }).observe(stage);
  render();
}
