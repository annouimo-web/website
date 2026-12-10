import type { Reader, Branch, Commit } from '@annouimo-web/reader';
import type { AnnSelect } from '../../../../../shared/design/controls/agents/select';
import { changeCountsElement } from '../navigation/navigation';
import type { ChangeCounts } from './comparison';
import { renderCommitGraph } from './graph';

type Active = () => boolean;
type State = {
  repo:string; tracked:string; tip:string; current:string; branches:readonly Branch[];
  historyHeads:readonly string[]; baseline?:string; comparison?:string;
  compareKind:'baseline'|'temporary'; totals:ChangeCounts; busy:boolean;
};
type Host = {
  state:()=>State;
  run:(work:(active:Active)=>Promise<void>)=>Promise<void>;
  track:(branch:string)=>void;
  read:(sha:string)=>void;
  setBaseline:(sha:string)=>void;
  removeBaseline:()=>void;
  compare:(sha:string|undefined,kind:'baseline'|'temporary')=>void;
  check:()=>void;
  refresh:()=>void;
};

// 面板只负责选中提交、加载历史和显示操作状态；实际阅读版本由会话管理。
// 选中提交不等于切换版本，切换仓库时清空旧历史。
export function mountGitPanel(root:HTMLElement,core:Reader,host:Host){
  const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
  const panel=$('[data-git-panel]'), toggle=$<HTMLButtonElement>('[data-git-toggle]');
  const branch=$<AnnSelect>('#git-branch'), graph=$('[data-git-history]');
  const commits=new Map<string,Commit>(), cursors=new Map<string,number|undefined>();
  let repository='', selected='', signature='', lastReading='';
  const short=(sha?:string)=>sha?.slice(0,7)||'—';
  function reset(state:State){
    if(repository!==state.repo||!state.current){
      repository=state.repo;commits.clear();cursors.clear();selected=state.current;signature='';lastReading=state.current;
      graph.replaceChildren();
    }
    if(!selected||selected===lastReading&&lastReading!==state.current)selected=state.current;
    lastReading=state.current;
  }
  function starts(state:State){return [...state.historyHeads];}
  function sources(state:State){
    const result=starts(state);
    if(state.current&&!result.includes(state.current)&&(cursors.has(state.current)||!commits.has(state.current)))result.push(state.current);
    return result;
  }
  function setOpen(open:boolean){
    panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
  }
  function sync(){
    const state=host.state();reset(state);
    if(!state.current)setOpen(false);
    toggle.disabled=!state.current||(state.busy&&panel.hidden);
    $('[data-git-tracked]').textContent=state.tracked;
    const choices=state.branches.map(item=>({value:item.name,label:item.name}));
    if(state.tracked&&!choices.some(item=>item.value===state.tracked))choices.unshift({value:state.tracked,label:state.tracked+'（已移除）'});
    if(typeof branch.setOptions==='function'){
      const value=JSON.stringify(choices);
      if(branch.dataset.signature!==value){branch.setOptions(choices,state.tracked);branch.dataset.signature=value;}
      else if(branch.value!==state.tracked)branch.value=state.tracked;
      branch.querySelector<HTMLButtonElement>('.ann-select-trigger')!.disabled=state.busy||!choices.length;
    }
    const disable=(selector:string,disabled:boolean)=>{$<HTMLButtonElement>(selector).disabled=state.busy||disabled;};
    disable('[data-git-tip]',!state.tip||state.tip===state.current);
    disable('[data-git-check]',!state.tracked||!state.current);
    disable('[data-git-refresh]',!state.repo||!state.current);
    disable('[data-git-read]',!selected||selected===state.current);
    disable('[data-git-baseline]',!selected||selected===state.baseline);
    disable('[data-git-temp]',!selected||selected===state.current);
    disable('[data-git-compare]',!state.baseline&&!state.comparison);
    disable('[data-git-remove-base]',!state.baseline);
    const more=$<HTMLButtonElement>('[data-git-more]');
    more.hidden=!sources(state).some(start=>cursors.get(start)!>0);
    more.disabled=state.busy;
    $('[data-git-history-status]').textContent=state.busy?'正在读取…':commits.size+' 个已加载提交';
    $('[data-git-selected]').textContent=short(selected);
    $('[data-git-base-label]').textContent=short(state.baseline);
    $('[data-git-reading-label]').textContent=short(state.current);
    $('[data-git-compare]').textContent=state.comparison?'退出比较':'比较基准与当前';
    $('[data-git-compare-label]').textContent=state.comparison?(state.compareKind==='temporary'?'临时比较 · ':'比较 · ')+short(state.comparison)+' → '+short(state.current):'未进入比较';
    const summary=$('[data-git-summary]');
    summary.hidden=!state.comparison;summary.replaceChildren(changeCountsElement(state.totals));
    if(panel.hidden)return;
    const next=JSON.stringify([[...commits.keys()],state.branches,selected,state.current,state.baseline]);
    if(next===signature)return;
    if(commits.size)renderCommitGraph(graph,[...commits.values()],state.branches,
      {selected,reading:state.current,baseline:state.baseline},sha=>{selected=sha;sync();});
    else graph.replaceChildren();
    signature=next;
  }
  // 面板打开时才读取提交历史；每个起始提交独立记住下一页，按 SHA 去重。
  // 当前阅读提交不在已加载历史中时，再单独补取；切换仓库后丢弃旧请求的结果。
  async function load(active:Active,more=false){
    const state=host.state();reset(state);
    if(panel.hidden||!state.current)return;
    const fixed=state.repo;
    const loadStart=async(start:string)=>{
      const page=cursors.has(start)?(more?cursors.get(start):undefined):1;
      if(!page||!active()||host.state().repo!==fixed)return;
      const result=await core.listCommits(fixed,start,page);
      if(!active()||host.state().repo!==fixed)return;
      for(const commit of result.commits)commits.set(commit.sha,commit);
      cursors.set(start,result.next);
    };
    const primary=starts(state);
    for(const start of primary)await loadStart(start);
    if(active()&&!primary.includes(state.current)&&(cursors.has(state.current)||!commits.has(state.current)))await loadStart(state.current);
  }
  toggle.onclick=()=>{
    if(!panel.hidden){setOpen(false);sync();return;}
    setOpen(true);sync();void host.run(active=>load(active));
  };
  $('[data-git-close]').onclick=()=>{setOpen(false);sync();toggle.focus({preventScroll:true});};
  branch.addEventListener('change',()=>host.track(branch.value));
  $('[data-git-tip]').onclick=()=>{const tip=host.state().tip;if(tip){selected=tip;host.read(tip);}};
  $('[data-git-check]').onclick=host.check;
  $('[data-git-refresh]').onclick=host.refresh;
  $('[data-git-more]').onclick=()=>void host.run(active=>load(active,true));
  $('[data-git-read]').onclick=()=>host.read(selected);
  $('[data-git-baseline]').onclick=()=>host.setBaseline(selected);
  $('[data-git-temp]').onclick=()=>host.compare(selected,'temporary');
  $('[data-git-compare]').onclick=()=>{const state=host.state();host.compare(state.comparison?undefined:state.baseline,'baseline');};
  $('[data-git-remove-base]').onclick=host.removeBaseline;
  $<HTMLFormElement>('[data-git-sha-form]').onsubmit=event=>{
    event.preventDefault();const sha=$<HTMLInputElement>('[data-git-sha]').value.trim().toLowerCase();
    if(/^[0-9a-f]{40}$/.test(sha)&&!host.state().busy)host.read(sha);
  };
  return {sync,load,close:()=>{if(panel.hidden)return false;setOpen(false);sync();return true;}};
}
