import { GitHubError, type Snapshot, type Repository } from '@annouimo-web/reader';
import type { ReadingSession, Active } from '../app/session';
import type { ReadingTarget } from './links';
import { readSemantic } from '../navigation/semantic';

// 设置和选择器共享归档筛选；设置仍保留手动隐藏项，便于恢复。
export function filterRepositories(items:readonly Repository[],showArchived:boolean){
  return items.filter(item=>showArchived||!item.archived);
}

// 直接打开仓库时，从默认分支的最新提交和根目录开始；
// 链接另有指定时按链接打开，只有恢复阅读才沿用旧记录。指定的分支和提交找不到时不回退。
export async function browseRepository(s:ReadingSession,target:string,active:Active,explicit?:ReadingTarget,items?:Repository[],strictPath=false) {
  const owner=target.split('/')[0];
  let repos=items??await s.core.listRepositories(owner);
  if(!active())return;
  if(!items&&!repos.some(item=>item.fullName===target))repos=await s.core.listRepositories(owner,true);
  if(!active())return;
  const available=await s.core.listBranches(target,!!explicit);
  if(!active())return;
  const saved=explicit?undefined:s.rememberedPosition(target);
  // 从 GitHub 获取实际默认分支，不用分支列表的第一项代替；复用 Core 的仓库列表。
  const defaultBranch=repos.find(item=>item.fullName===target)?.defaultBranch;
  const branch=available.find(item=>item.name===(explicit?.branch??saved?.branch))
    ??(!explicit?.branch?available.find(item=>item.name===defaultBranch):undefined);
  if(!branch)throw new Error(explicit?.branch?'找不到指定分支：'+explicit.branch:'此仓库没有可读的默认分支。');
  let next:Snapshot;
  const commit=explicit?.commit??(saved?.branch===branch.name?saved.commit:branch.commit);
  try{next=await s.core.open(target,commit);}
  catch(error){
    // 只有恢复的旧提交已不存在（404）时才回退；临时网络错误不改变阅读版本。
    if(!(error instanceof GitHubError)||error.status!==404||!saved||commit===branch.commit)throw error;
    next=await s.core.open(target,branch.commit);
  }
  if(!active())return;
  const semantics=await readSemantic(next);
  if(!active())return;
  const baselineSha=s.settings.baselines[target+':'+branch.name];
  const baseline=baselineSha ? (baselineSha===next.commit?next:await s.core.open(target,baselineSha)) : undefined;
  if(!active())return;
  const path=explicit?.path??saved?.path??'';
  // 通过链接打开文件或目录时，找不到该路径就显示根目录，并告诉用户原因。
  const missing=!!explicit&&!!path&&!next.entries.some(entry=>entry.path===path);
  if(missing&&strictPath)throw Error('找不到 GitHub 链接指定的路径');
  s.owner=owner;s.repos=repos;s.repo=target;s.branches=available;s.baseline=baseline;
  s.installSnapshot(next,branch.name,branch.commit,missing?'':path,semantics);
  if(explicit?.anchor&&!missing){s.anchor=explicit.anchor;s.difference=undefined;}
  if(missing)s.notice('找不到指定路径：'+path+'，已打开根目录。');
}

// 切换所有者时优先恢复最近阅读的仓库，否则选第一个可见仓库。
// 刷新列表和调整筛选不打断阅读；确认仓库不再公开时仍停止访问。
export async function browseOwner(s:ReadingSession,target:string,active:Active,refresh=false) {
  if(!target)return;
  const items=await s.core.listRepositories(target,refresh);
  if(!active())return;
  if(s.owner===target&&s.snapshot){
    if(refresh){
      await s.core.listBranches(s.repo,true);
      if(!active())return;
    }
    s.repos=items;return;
  }
  const visible=filterRepositories(items,s.settings.archived).filter(item=>!s.settings.hidden.includes(item.fullName));
  const next=visible.find(item=>item.fullName===s.preferredRepository(target))??visible[0];
  if(next)await browseRepository(s,next.fullName,active,undefined,items);
  else if(active()){
    s.clearOwner();s.owner=target;s.repos=items;
    s.notice('此所有者没有可见的公开仓库。');
  }
}
