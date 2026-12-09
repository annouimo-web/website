import { GitHubError, type Snapshot } from '@annouimo-web/reader';
import type { ReadingSession, Active } from './session';

// 切换仓库优先恢复上次阅读的分支、提交和路径；没有记录时打开默认分支。
// Website 特例优先使用 dev。只有旧提交已不存在（404）时才回退到分支最新提交，
// 临时网络错误不会悄悄改变阅读版本。
export async function browseRepository(s:ReadingSession,target:string,active:Active) {
  const available=await s.core.listBranches(target);
  if(!active())return;
  const saved=s.rememberedPosition(target);
  const defaultBranch=s.repos.find(item=>item.fullName===target)?.defaultBranch;
  const branch=available.find(item=>item.name===saved?.branch)
    ??available.find(item=>item.name===(target==='annouimo-web/website'?'dev':defaultBranch))
    ??available.find(item=>item.name===defaultBranch)??available[0];
  if(!branch){
    s.repo=target;s.branches=available;s.tracked=s.tip='';
    s.clearReading();s.notice('此仓库没有可读分支。');return;
  }
  let next:Snapshot;
  try{next=await s.core.open(target,saved?.branch===branch.name?saved.commit:branch.commit);}
  catch(error){
    if(!(error instanceof GitHubError)||error.status!==404||!saved||saved.commit===branch.commit)throw error;
    next=await s.core.open(target,branch.commit);
  }
  if(!active())return;
  s.repo=target;s.branches=available;s.baseline=undefined;
  s.installSnapshot(next,branch.name,branch.commit,saved?.path??'');
}

// 关注账户时只读取公开仓库列表，不扫描文件和提交历史。
// 刷新后如果原仓库从列表中消失，再检查它是否仍可公开访问。
// 优先保留当前仓库，其次恢复该账户上次访问的仓库。
export async function browseOwner(s:ReadingSession,target:string,active:Active,refresh=false) {
  const items=await s.core.listRepositories(target,refresh);
  if(!active())return;
  const previousRepo=s.owner===target?s.repo:'';
  if(refresh&&previousRepo&&!items.some(item=>item.fullName===previousRepo)){
    try{await s.core.listBranches(previousRepo,true);}
    catch(error){if(s.core.isAccessible(previousRepo))throw error;}
    if(!active())return;
  }
  s.owner=target;s.repos=items;
  const visible=s.visibleRepos();
  if(visible.some(item=>item.fullName===previousRepo)&&s.snapshot)return;
  const preferred=s.preferredRepository(target);
  const next=visible.find(item=>item.fullName===preferred)
    ??visible.find(item=>item.fullName==='annouimo-web/website')??visible[0];
  s.clearReading();s.repo=s.tracked=s.tip='';s.branches=[];
  if(next)await browseRepository(s,next.fullName,active);
}
