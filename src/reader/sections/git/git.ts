import type { ReadingSession, Active } from '../session';
import { savePreferences } from '../agents/preferences';
import { mountGitPanel } from './agents/panel';

type Run = (work:(active:Active)=>Promise<void>)=>Promise<void>;

/**
 * Git 操作的业务边界：
 * - 追踪分支只决定更新来源，阅读提交独立固定。
 * - 保存基准是本地行为；临时比较不改变保存的基准。
 * - 比较始终持有两个固定快照，关闭面板不退出比较。
 * 历史分页、选中行与 SVG 属于面板实现，不属于阅读状态。
 */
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

  // 首次打开只读取追踪分支和默认分支的近期历史；相同 SHA 去重。
  // 如当前阅读提交不在其中，面板按需补取，不全量扫描仓库。
  const historyHeads=()=>[...new Set([s.tip,s.branches.find(b=>
    b.name===s.repos.find(item=>item.fullName===s.repo)?.defaultBranch)?.commit].filter((sha):sha is string=>!!sha))];
  const panel=mountGitPanel(root,s.core,{
    state:()=>({repo:s.repo,tracked:s.tracked,tip:s.tip,current:s.snapshot?.commit??'',branches:s.branches,
      historyHeads:historyHeads(),
      baseline:s.savedBaseline,comparison:s.baseline?.commit,compareKind:s.compareKind,totals:s.totals,busy:s.busy}),
    run,
    // 仅改变追踪引用，不重新打开仓库或文件。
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
    // 显式刷新引用。发现新版本只提示，由人决定何时阅读。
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
