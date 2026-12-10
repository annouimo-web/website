import type { ReadingSession, Active } from '../session';
import { savePreferences } from '../preferences';
import { mountGitPanel } from './panel';

type Run = (work:(active:Active)=>Promise<void>)=>Promise<void>;

// 追踪分支只决定从哪里检查更新，不会自动切换阅读提交。
// 保存基准只修改本地设置，临时比较不改变它；比较使用两个固定版本，关闭面板也不会退出比较。
export function mountGit(root:HTMLElement, s:ReadingSession, run:Run, render:()=>void, notice:(message:string)=>void) {
  function endComparison() {
    if(!s.snapshot||s.busy)return;
    s.baseline=undefined;s.rebuild();render();
  }
  function startComparison(commit:string|undefined,kind:'baseline'|'temporary') {
    if(s.busy)return;
    if(!commit){endComparison();return;}
    void run(async active=>{
      const fixed=s.snapshot;
      if(!fixed)return;
      const before=await s.core.open(fixed.repository,commit);
      if(!active()||s.snapshot!==fixed)return;
      s.baseline=before;s.compareKind=kind;s.rebuild();
    });
  }

  // 历史从追踪分支和默认分支的最新提交开始读取，相同 SHA 只读一次。
  const historyHeads=()=>[...new Set([s.tip,s.branches.find(b=>
    b.name===s.repos.find(item=>item.fullName===s.repo)?.defaultBranch)?.commit].filter((sha):sha is string=>!!sha))];
  const panel=mountGitPanel(root,s.core,{
    state:()=>({repo:s.repo,tracked:s.tracked,tip:s.tip,current:s.snapshot?.commit??'',branches:s.branches,
      historyHeads:historyHeads(),
      baseline:s.savedBaseline,comparison:s.baseline?.commit,compareKind:s.compareKind,totals:s.totals,busy:s.busy}),
    run,
    track:name=>{
      const branch=s.branches.find(item=>item.name===name);
      if(!branch||s.busy)return;
      void run(async active=>{if(active()){s.tracked=branch.name;s.tip=branch.commit;s.persist();}});
    },
    read:sha=>{if(sha&&!s.busy)void run(active=>s.openCommit(sha,active));},
    setBaseline:sha=>{
      if(!s.snapshot||s.busy||!sha)return;
      s.settings.baselines[s.baselineKey]=sha;savePreferences(s.settings);render();
    },
    removeBaseline:()=>{
      if(s.busy)return;
      delete s.settings.baselines[s.baselineKey];savePreferences(s.settings);render();
    },
    compare:startComparison,
    // 检查更新只提示新版本，由人决定何时切换。
    check:()=>void run(async active=>{
      const latest=await s.core.resolveBranch(s.repo,s.tracked);
      if(!active())return;
      s.tip=latest;s.branches=s.branches.map(branch=>branch.name===s.tracked?{...branch,commit:latest}:branch);
      notice(latest===s.snapshot?.commit?'当前已是分支最新提交。':'发现可切换的分支提交。');
    }),
    refresh:()=>void run(async active=>{
      const latest=await s.core.listBranches(s.repo,true);
      if(!active())return;
      s.branches=latest;s.tip=latest.find(branch=>branch.name===s.tracked)?.commit??'';
      notice(s.tip?'已刷新分支列表':'追踪分支已移除，请选择其他分支。');
    }),
  });
  return {...panel,endComparison};
}
