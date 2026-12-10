import type { ReadingSession, Active } from '../app/session';
import { savePreferences } from '../workspace/preferences';
import { mountGitPanel } from './panel';

type Run = (work:(active:Active)=>Promise<void>)=>Promise<void>;

export function mountGit(root:HTMLElement, s:ReadingSession, run:Run, render:()=>void, notice:(message:string)=>void) {
  // 获取更新与切换阅读版本分离，避免打断正在进行的阅读。
  const historyHeads=()=>[...new Set([s.tip,s.branches.find(b=>
    b.name===s.repos.find(item=>item.fullName===s.repo)?.defaultBranch)?.commit].filter((sha):sha is string=>!!sha))];
  function setBaseline(sha:string|undefined){
    if(!s.snapshot||s.busy)return;
    void run(async active=>{
      const before=sha?(sha===s.snapshot?.commit?s.snapshot:await s.core.open(s.repo,sha)):undefined;
      if(!active())return;
      if(sha)s.settings.baselines[s.baselineKey]=sha;
      else delete s.settings.baselines[s.baselineKey];
      s.baseline=before;savePreferences(s.settings);s.rebuild();
      notice(sha?'已确认基准版本。':'已清除基准。');
    });
  }
  return mountGitPanel(root,s.core,{
    state:()=>({repo:s.repo,tracked:s.tracked,tip:s.tip,current:s.snapshot?.commit??'',branches:s.branches,
      historyHeads:historyHeads(),baseline:s.savedBaseline,busy:s.busy}),
    run,
    track:name=>{
      const branch=s.branches.find(item=>item.name===name);
      if(!branch||s.busy)return;
      void run(async active=>{
        const sha=s.settings.baselines[s.repo+':'+name];
        const before=sha?await s.core.open(s.repo,sha):undefined;
        if(!active())return;
        s.tracked=name;s.tip=branch.commit;s.baseline=before;s.rebuild();
      });
    },
    read:sha=>{if(sha&&!s.busy)void run(active=>s.openCommit(sha,active));},
    setBaseline,removeBaseline:()=>setBaseline(undefined),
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
}
