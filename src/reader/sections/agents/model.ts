import raw from './generated/snapshots.json';
export type Sample={id:string;kind:'markdown'|'image'|'source';raw:string};
export type Snapshot={repo:string;branch:string;sha:string;entries:{path:string;type:string;sha:string;size?:number}[];samples:Record<string,Sample>};
export const snapshots=raw as Snapshot[];
export type Node={id:string;name:string;kind:'org'|'repo'|'dir'|'file';path?:string;repo?:string;children:Node[];muted?:boolean;aux?:boolean;size?:number};
const aux=/^(\.gitignore|\.gitattributes|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|.*\.lock)$/;
export function makeTree(versions:Map<string,string>){
 const roots:Node[]=[];
 for(const repo of [...new Set(snapshots.map(s=>s.repo))]){
  const s=snapshots.find(s=>s.repo===repo&&s.branch===versions.get(repo))||snapshots.find(s=>s.repo===repo)!;
  const [owner,name]=repo.split('/');let org=roots.find(n=>n.name===owner);
  if(!org){org={id:owner,name:owner,kind:'org',children:[]};roots.push(org)}
  const project:Node={id:repo,name,kind:'repo',repo,path:'',children:[]};org.children.push(project);
  const index=new Map<string,Node>([['',project]]);
  for(const e of [...s.entries].sort((a,b)=>a.path.split('/').length-b.path.split('/').length)){
   const parts=e.path.split('/'),name=parts.pop()!,parent=index.get(parts.join('/'));if(!parent)continue;
   const n:Node={id:repo+'/'+e.path,name,kind:e.type==='tree'?'dir':'file',path:e.path,repo,children:[],size:e.size,muted:e.type==='tree'&&name==='agents',aux:e.type==='blob'&&aux.test(name)};
   parent.children.push(n);index.set(e.path,n);
  }
  function compact(n:Node){
   for(const c of n.children)compact(c);
   if(n.kind==='dir'&&!n.muted&&n.children.length===1&&n.children[0].kind==='dir'){
    const c=n.children[0];n.name+='/'+c.name;n.id=c.id;n.path=c.path;n.muted=c.muted;n.children=c.children;
   }
   n.children.sort((a,b)=>Number(a.kind==='file')-Number(b.kind==='file')||Number(!!a.muted)-Number(!!b.muted)||a.name.localeCompare(b.name));
  }
  compact(project);
 }
 return roots;
}
export function findPath(roots:Node[],id:string):Node[]{for(const n of roots){if(n.id===id)return[n];const rest=findPath(n.children,id);if(rest.length)return[n,...rest]}return[]}
export function getLevels(path:Node[]){
 const levels:{id:string;title:string;items:Node[]}[]=[];
 for(const n of path)if(n.kind==='repo'||n.kind==='dir')levels.push({id:n.id,title:n.name,items:n.children});
 return levels;
}
export function layout(width:number,count:number,reading:boolean,full:boolean){
 if(reading&&(full||width<700))return {cut:count,cols:0,tree:false};
 if(width<700)return {cut:Math.max(0,count-1),cols:1,tree:false};
 const available=reading?width-Math.min(700,Math.max(420,width-280)):width;
 if(count*220<=available)return {cut:0,cols:count,tree:false};
 const cols=Math.max(0,Math.min(count-1,Math.floor((available-280)/220)));
 return {cut:count-cols,cols,tree:true};
}
