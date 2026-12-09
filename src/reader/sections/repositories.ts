import { GitHubError, type Snapshot } from '@annouimo-web/reader';
import type { ReadingSession, Active } from './session';

/** 切换仓库优先恢复上次阅读位置，而不是强制打开最新版本。
 * 只有固定快照读取成功，且仍是最新操作，才替换当前仓库。 */
export async function browseRepository(s:ReadingSession,target:string,active:Active) {
  const available=await s.core.listBranches(target);
  if(!active())return;
  const saved=s.rememberedPosition(target);
  const defaultBranch=s.repos.find(item=>item.fullName===target)?.defaultBranch;
  // Website 的开发版本优先，其余仓库使用自己的默认分支。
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
    // 旧提交失效才回退 HEAD，暂时网络错误不悄悄切换版本。
    if(!(error instanceof GitHubError)||error.status!==404||!saved||saved.commit===branch.commit)throw error;
    next=await s.core.open(target,branch.commit);
  }
  if(!active())return;
  s.repo=target;s.branches=available;s.baseline=undefined;
  s.installSnapshot(next,branch.name,branch.commit,saved?.path??'');
}

/** 关注账户只发现公开仓库，不扫描文件和历史。刷新时如果原仓库消失，
 * 额外验证公开性；确认访问撤销后不继续使用旧缓存。 */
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
