import type { Reader, Branch, Commit } from '@annouimo-web/reader';
import type { AnnSelect } from '../../../../../shared/design/controls/agents/select';
import { renderCommitGraph } from './graph';

type Active=()=>boolean;
type State={repo:string;tracked:string;tip:string;current:string;branches:readonly Branch[];historyHeads:readonly string[];baseline?:string;busy:boolean};
type Host={state:()=>State;run:(work:(active:Active)=>Promise<void>)=>Promise<void>;track:(branch:string)=>void;read:(sha:string)=>void;setBaseline:(sha:string)=>void;removeBaseline:()=>void;check:()=>void;refresh:()=>void};

export function mountGitPanel(root:HTMLElement,core:Reader,host:Host){
  const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
  const panel=$<HTMLDialogElement>('[data-git-panel]'), graph=$('[data-git-history]');
  const branch=$<AnnSelect>('#git-branch'), menu=$('[data-git-actions]'), menuButton=$<HTMLButtonElement>('[data-git-menu]');
  const primary=$<HTMLButtonElement>('[data-git-primary]');
  const commits=new Map<string,Commit>(),cursors=new Map<string,number|undefined>();
  let repository='',signature='';
  function reset(s:State){
    if(repository!==s.repo||!s.current){repository=s.repo;commits.clear();cursors.clear();signature='';graph.replaceChildren();}
  }
  function sources(s:State){return [...new Set([...s.historyHeads,s.current,s.baseline].filter((sha):sha is string=>!!sha))];}
  function close(){if(!panel.open)return false;panel.close();return true;}
  function read(sha:string){if(host.state().busy)return;close();host.read(sha);}
  function hideMenu(){menu.hidden=true;menuButton.setAttribute('aria-expanded','false');}
  function sync(){
    const s=host.state();reset(s);
    if(!s.current)close();
    const choices=s.branches.map(item=>({value:item.name,label:item.name}));
    if(s.tracked&&!choices.some(item=>item.value===s.tracked))choices.unshift({value:s.tracked,label:s.tracked+'（已移除）'});
    if(typeof branch.setOptions==='function'){
      const value=JSON.stringify(choices);
      if(branch.dataset.signature!==value){branch.setOptions(choices,s.tracked);branch.dataset.signature=value;}
      else if(branch.value!==s.tracked)branch.value=s.tracked;
      branch.querySelector<HTMLButtonElement>('.ann-select-trigger')!.disabled=s.busy||!choices.length;
    }
    const disable=(selector:string,disabled=false)=>{$<HTMLButtonElement>(selector).disabled=s.busy||!s.current||disabled;};
    disable('[data-git-check]',!s.tracked);disable('[data-git-tip]',!s.tip||s.tip===s.current);
    disable('[data-git-confirm]',s.baseline===s.current);disable('[data-git-refresh]');disable('[data-git-toggle]');
    disable('[data-git-remove-base]',!s.baseline);disable('[data-git-menu]');
    const action=s.tip&&s.tip!==s.current?'tip':s.current!==s.baseline?'confirm':'check';
    primary.textContent=action==='tip'?'阅读最新版本':action==='confirm'?'确认当前版本':'获取更新';
    primary.disabled=s.busy||!s.current;primary.onclick=()=>{if(action==='tip')read(s.tip);else if(action==='confirm')host.setBaseline(s.current);else host.check();};
    $('[data-git-tracked]').textContent=s.tracked;
    const more=$<HTMLButtonElement>('[data-git-more]');more.hidden=!sources(s).some(sha=>(cursors.get(sha)??0)>0);more.disabled=s.busy;
    $('[data-git-history-status]').textContent=s.busy?'正在读取…':commits.size+' 个已加载提交';
    if(!panel.open)return;
    const next=JSON.stringify([[...commits.keys()],s.branches,s.current,s.baseline]);
    if(next===signature)return;
    renderCommitGraph(graph,[...commits.values()],s.branches,{selected:s.current,reading:s.current,baseline:s.baseline},read,
      sha=>{if(!host.state().busy){close();host.setBaseline(sha);}});
    signature=next;
  }
  // 历史只在弹窗打开时加载；每个起始提交独立分页，按 SHA 去重。
  async function load(active:Active,more=false){
    const s=host.state();reset(s);if(!panel.open||!s.current)return;
    for(const start of sources(s)){
      const page=cursors.has(start)?(more?cursors.get(start):undefined):commits.has(start)&&!s.historyHeads.includes(start)?undefined:1;
      if(!page||!active()||host.state().repo!==s.repo)continue;
      const result=await core.listCommits(s.repo,start,page);
      if(!active()||host.state().repo!==s.repo)return;
      for(const commit of result.commits)commits.set(commit.sha,commit);
      cursors.set(start,result.next);
    }
  }
  menuButton.onclick=()=>{menu.hidden=!menu.hidden;menuButton.setAttribute('aria-expanded',String(!menu.hidden));};
  menu.addEventListener('click',hideMenu);
  document.addEventListener('pointerdown',e=>{if(e.target instanceof Node&&!menu.parentElement?.contains(e.target))hideMenu();});
  root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){e.preventDefault();hideMenu();menuButton.focus();}});
  $('[data-git-toggle]').onclick=()=>{if(!panel.open){panel.showModal();sync();void host.run(active=>load(active));}};
  $('[data-git-close]').onclick=close;
  branch.addEventListener('change',()=>host.track(branch.value));
  $('[data-git-tip]').onclick=()=>read(host.state().tip);
  $('[data-git-check]').onclick=host.check;
  $('[data-git-confirm]').onclick=()=>host.setBaseline(host.state().current);
  $('[data-git-refresh]').onclick=host.refresh;
  $('[data-git-more]').onclick=()=>void host.run(active=>load(active,true));
  $('[data-git-remove-base]').onclick=()=>{close();host.removeBaseline();};
  $<HTMLFormElement>('[data-git-sha-form]').onsubmit=e=>{e.preventDefault();const sha=$<HTMLInputElement>('[data-git-sha]').value.trim().toLowerCase();if(/^[0-9a-f]{40}$/.test(sha))read(sha);};
  return {sync,load,close};
}
