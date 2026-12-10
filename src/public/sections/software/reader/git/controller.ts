import type { ReadingSession, Active } from '../app/session';
import { savePreferences } from '../workspace/preferences';
import { mountGitPanel } from './panel';

type Run = (work:(active:Active)=>Promise<void>)=>Promise<void>;

// # Git 操作
// 将 Git 面板中的操作交给阅读会话处理。
export function mountGit(root:HTMLElement, s:ReadingSession, run:Run, render:()=>void, notice:(message:string)=>void) {
  // ## 结束比较
  // 清除本次比较的起点，恢复正常目录和正文，不改变保存的基准。
  function endComparison() {
    if(!s.snapshot||s.busy)return;
    s.baseline=undefined;s.rebuild();render();
  }
  // ## 开始比较
  // 取出指定提交，与正在阅读的固定版本比较。关闭 Git 面板不会结束比较。
  function startComparison(commit:string|undefined,kind:'baseline'|'temporary') {
    if(s.busy)return;
    if(!commit){endComparison();return;}
    void run(async active=>{
      const fixed=s.snapshot;
      if(!fixed)return;
      const before=await s.core.open(fixed.repository,commit);
      // 如果等待期间已经切换阅读对象，就不再使用旧请求的结果。
      if(!active()||s.snapshot!==fixed)return;
      s.baseline=before;s.compareKind=kind;s.rebuild();
    });
  }

  // ## 提交历史
  // 同时从追踪分支和默认分支开始读取，避免遗漏尚未合并的历史。相同提交只读一次。
  const historyHeads=()=>[...new Set([s.tip,s.branches.find(b=>
    b.name===s.repos.find(item=>item.fullName===s.repo)?.defaultBranch)?.commit].filter((sha):sha is string=>!!sha))];
  const panel=mountGitPanel(root,s.core,{
    state:()=>({repo:s.repo,tracked:s.tracked,tip:s.tip,current:s.snapshot?.commit??'',branches:s.branches,
      historyHeads:historyHeads(),
      baseline:s.savedBaseline,comparison:s.baseline?.commit,compareKind:s.compareKind,totals:s.totals,busy:s.busy}),
    run,
    // ## 切换分支
    // **不改变正在阅读的版本。** 只决定从哪个分支检查更新。
    track:name=>{
      const branch=s.branches.find(item=>item.name===name);
      if(!branch||s.busy)return;
      void run(async active=>{if(active()){s.tracked=branch.name;s.tip=branch.commit;s.persist();}});
    },
    // 只有主动阅读某个提交，才切换实际的阅读版本。
    read:sha=>{if(sha&&!s.busy)void run(active=>s.openCommit(sha,active));},
    // ## 保存比较基准
    // 基准保存在本地设置中。临时比较不会覆盖它。
    setBaseline:sha=>{
      if(!s.snapshot||s.busy||!sha)return;
      s.settings.baselines[s.baselineKey]=sha;savePreferences(s.settings);render();
    },
    removeBaseline:()=>{
      if(s.busy)return;
      delete s.settings.baselines[s.baselineKey];savePreferences(s.settings);render();
    },
    compare:startComparison,
    // ## 检查更新
    // 只查询追踪分支的最新提交，发现更新后由人决定何时阅读。
    check:()=>void run(async active=>{
      const latest=await s.core.resolveBranch(s.repo,s.tracked);
      if(!active())return;
      s.tip=latest;s.branches=s.branches.map(branch=>branch.name===s.tracked?{...branch,commit:latest}:branch);
      notice(latest===s.snapshot?.commit?'当前已是分支最新提交。':'发现可切换的分支提交。');
    }),
    // 刷新整个分支列表，也能发现追踪分支已经被删除。
    refresh:()=>void run(async active=>{
      const latest=await s.core.listBranches(s.repo,true);
      if(!active())return;
      s.branches=latest;s.tip=latest.find(branch=>branch.name===s.tracked)?.commit??'';
      notice(s.tip?'已刷新分支列表':'追踪分支已移除，请选择其他分支。');
    }),
  });
  return {...panel,endComparison};
}
