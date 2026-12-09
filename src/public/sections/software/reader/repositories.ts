import { GitHubError, type Snapshot } from '@annouimo-web/reader';
import type { ReadingSession, Active } from './session';

// 切换仓库优先恢复上次阅读的分支、提交和路径；没有记录时打开默认分支。
// Website 特例优先使用 dev。只有旧提交已不存在（404）时才回退到分支最新提交，
// 临时网络错误不会悄悄改变阅读版本。
// 待实现设计：删除 Website 特例。直接打开仓库时，从默认分支的最新提交和根目录开始；
// 链接另有指定时按链接打开，只有恢复阅读才沿用旧记录。指定的分支和提交找不到时不回退。
export async function browseRepository(s:ReadingSession,target:string,active:Active) {
  const available=await s.core.listBranches(target);
  if(!active())return;
  const saved=s.rememberedPosition(target);
  // 待实现设计：从 GitHub 获取实际默认分支，不用分支列表的第一项代替；优先复用 Core。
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
  // 待实现设计：通过链接打开文件或目录时，找不到该路径就显示根目录，并告诉用户原因。
  s.installSnapshot(next,branch.name,branch.commit,saved?.path??'');
}

// 关注账户时只读取公开仓库列表，不扫描文件和提交历史。
// 刷新后如果原仓库从列表中消失，再检查它是否仍可公开访问。
// 优先保留当前仓库，其次恢复该账户上次访问的仓库。
// 待实现设计：切换所有者时优先恢复最近阅读的仓库，否则选第一个可见仓库，不再优先 Website。
// 刷新列表和调整筛选不打断阅读；确认仓库不再公开时仍停止访问。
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
