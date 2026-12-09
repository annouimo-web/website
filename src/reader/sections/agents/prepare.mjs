// Only pinned public repositories; never execute their contents or use credentials.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,posix} from 'node:path';
const root='src/reader/sections/agents/generated', assets='src/reader/assets/samples';
const specs=[
 ['annouimo-web/website','dev','808cdb18580ceba37a75d51f15b7c95a00b4e399',['README.md','AGENTS.md','package.json','astro.config.mjs','docs/deployment.md','src/admin/sections/gallery/Home.astro','src/admin/sections/gallery/Library.astro','src/admin/sections/gallery/Collection.astro','src/admin/sections/gallery/ProgressControl.astro','src/admin/sections/gallery/WorkDetail.astro','src/admin/sections/gallery/navigation.ts','src/shared/design/layout/Page.astro','src/shared/design/layout/Topbar.astro','src/shared/design/layout/Site.astro','src/shared/design/layout/Heading.astro','src/shared/design/layout/Home.astro','src/shared/design/layout/navigation.ts','src/shared/design/controls/Select.astro']],
 ['annouimo-web/website','main','70c632f130c0a42744ac26bba0f57b4485229493',['README.md','AGENTS.md','src/shared/design/Page.astro','src/shared/design/Heading.astro','src/shared/design/Topbar.astro']],
 ['annouimo-web/reader','dev/native','0b79a5cc09c132f2834d5cbffbc4f667ef10aa1f',['README.md','AGENTS.md','docs/agents/2026-12-09-web-architecture-decision.md']],
 ['Annouimo/electric-propulsion-lab','main','4997ecd9e95c7012261b316096bb77522767c445',['README.md','projects/minimal-pic/README.md','projects/minimal-pic/pic.py','projects/target-pic/README.md','projects/target-pic/target_pic.py','projects/particle-em/README.md','projects/particle-injection/README.md','projects/nonperiodic-field/README.md','projects/pic-energy/README.md']],
 ['Routilet/c-exam-kit','main','fbfc80643b4e525ed9fabce19aa0390bd37eea8a',['README.md','src/array_int_sort.h','src/date.h','src/bigint_core.h']]
];
rmSync(root,{recursive:true,force:true});rmSync(assets,{recursive:true,force:true});
mkdirSync(root,{recursive:true});mkdirSync(assets,{recursive:true});
const temp=mkdtempSync(join(tmpdir(),'reader-snapshots-'));
const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1'};
function git(dir,...args){return execFileSync('git',['-c','credential.helper=','-C',dir,...args],{encoding:'utf8',maxBuffer:32*1024*1024,env})}
const snapshots=[];
try{
 for(const [i,[repo,branch,sha,paths]] of specs.entries()){
  const dir=join(temp,String(i));mkdirSync(dir);git(dir,'init','-q');
  git(dir,'fetch','--quiet','--depth=1','--no-tags','https://github.com/'+repo+'.git',sha);
  if(git(dir,'rev-parse','FETCH_HEAD').trim()!==sha)throw Error('snapshot mismatch '+repo);
  const entries=git(dir,'ls-tree','-r','-t','-l','-z',sha).split('\0').filter(Boolean).map(row=>{
   const tab=row.indexOf('\t'),[mode,type,hash,size]=row.slice(0,tab).trim().split(/\s+/);
   return {path:row.slice(tab+1),type,sha:hash,...(size==='-'?{}:{size:Number(size)})};
  });
  const chosen=entries.filter(e=>e.type==='blob'&&(paths.includes(e.path)||(repo.includes('electric-propulsion')&&/^projects\/[^/]+\/figures\/.*\.svg$/.test(e.path)&&e.size<120000)));
  const samples={};
  for(const [j,e] of chosen.entries()){
   const id='s'+i+'-'+j, raw=git(dir,'show',sha+':'+e.path), kind=e.path.endsWith('.md')?'markdown':e.path.endsWith('.svg')?'image':'source';
   samples[e.path]={id,kind,raw:kind==='image'?'':raw};
   if(kind==='image')writeFileSync(join(assets,id+'.svg'),raw);
  }
  const prefix=process.env.WEBSITE_PAGES_PREVIEW==='1'?'/website/reader':'';
  for(const [path,sample] of Object.entries(samples)){
   if(sample.kind!=='markdown')continue;
   // Do not import repository frontmatter or executable HTML. Render representative prose and math using shared Astro Markdown.
   const md=sample.raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/,'').replace(/</g,'&lt;').replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,(_,alt,src)=>{
    const p=posix.normalize(posix.join(posix.dirname(path),src)), image=samples[p];
    return image?.kind==='image'?'!['+alt+']('+prefix+'/samples/'+image.id+'.svg)':'[图片：'+alt+'](https://github.com/'+repo+'/blob/'+sha+'/'+p.split('/').map(encodeURIComponent).join('/')+')';
   });
   writeFileSync(join(root,sample.id+'.md'),md);
  }
  snapshots.push({repo,branch,sha,entries,samples});
  console.log(repo,branch,sha.slice(0,7),entries.length+' entries',chosen.length+' samples');
 }
 writeFileSync(join(root,'snapshots.json'),JSON.stringify(snapshots));
}finally{rmSync(temp,{recursive:true,force:true})}
