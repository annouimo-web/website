import { GitHubError, type Snapshot } from '@annouimo-web/reader';
import type { ReadingSession, Active } from './session';

// 切换仓库优先恢复上次阅读的分支、提交和路径；没有记录时打开默认分支。
// Website 特例优先使用 dev。只有旧提交已不存在（404）时才回退到分支最新提交，
// 临时网络错误不会悄悄改变阅读版本。
// 待实现设计：删除 Website 的特殊分支规则。直接打开与恢复阅读使用同一套读取流程，
// 但初始目标不同：直接打开默认分支的最新提交和根目录；恢复阅读才使用保存的分支、提交和路径。
// URL 的 branch 指定追踪分支；commit 指定完整 SHA，两者可同时指定且相互独立。
// 未指定 branch 时使用仓库的默认分支，不能以分支列表首项替代默认分支。
// 直接指定的分支或提交不存在时提示错误，不回退到其他版本；只有恢复旧记录时保留原有 404 回退规则。
// 显式 path 必须在固定快照中精确存在；不存在时打开根目录并提示，不悄悄按父目录匹配。
// 先通过 Core 读取公开仓库元数据与分支、提交，确认目标有效后再安装会话；不自动关注所有者。
// 优先复用已有所有者仓库列表获取默认分支，不为此另建 GitHub 请求层。若需补充 Core 元数据接口再单独评估。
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
// 待实现设计：所有者列表用于发现仓库，删除优先 Website 的特例。
// 用户主动切换所有者时可恢复该所有者的最近仓库，否则选择首个可见仓库；
// 直接访问指定仓库不经过这个自动选仓库的流程。
// 刷新或调整过滤条件时保留当前阅读，只更新候选列表；确认仓库不再公开时仍按原规则撤销访问。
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
