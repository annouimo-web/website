import type {ReadingSession} from '../app/session';
import {errorMessage} from './preferences';

const el=(tag:string,text?:string,cls?:string)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
const link=(label:string,url:string)=>{const node=document.createElement('a');node.textContent=label;node.href=url;node.target='_blank';node.rel='noopener noreferrer';return node;};
const labels:Record<string,string>={success:'成功',failure:'失败',cancelled:'已取消',skipped:'已跳过',neutral:'中性',timed_out:'超时',action_required:'需处理',in_progress:'运行中',queued:'排队中',waiting:'等待中',requested:'已请求',pending:'待处理',completed:'已完成',built:'已发布',building:'构建中',errored:'构建失败'};
type Run=Awaited<ReturnType<ReadingSession['core']['repositoryActions']>>[number]&{workflow_id?:number};
const stateOf=(run:Run)=>run.conclusion||run.status;
const running=(run:Run)=>run.status!=='completed';
const failed=(run:Run)=>['failure','timed_out','action_required'].includes(stateOf(run));
function shortDate(value:string){
  const date=new Date(value);if(!Number.isFinite(date.getTime()))return '';
  const now=new Date();
  const time=date.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
  if(date.toDateString()===now.toDateString())return time;
  return date.toLocaleDateString([],{month:'numeric',day:'numeric',...(date.getFullYear()!==now.getFullYear()?{year:'numeric'}:{})})+' '+time;
}
function groupRuns(data:Run[]){
  const groups=new Map<string,Run[]>();
  // GitHub 返回最近创建的运行；按返回顺序取每个工作流的最新一次，不能用完成时间重新排序。
  for(const run of data){
    const key=Number.isSafeInteger(run.workflow_id)?String(run.workflow_id):run.name;
    const group=groups.get(key)??[];group.push(run);groups.set(key,group);
  }
  return groups;
}
export function mountRepositoryStatus(body:HTMLElement,s:ReadingSession,visible:()=>boolean,render:()=>void){
  const repo=s.repo,base='https://github.com/'+repo;
  const root=el('div',undefined,'reader-status-view'),head=el('div',undefined,'reader-status-head');
  head.append(el('span',repo,'meta'));
  const refresh=document.createElement('button');refresh.type='button';refresh.className='ann-button';refresh.dataset.variant='quiet';refresh.textContent='刷新';head.append(refresh);root.append(head);
  const actions=el('section'),pages=el('section');
  const actionsHead=el('div',undefined,'reader-status-section-head');
  actionsHead.append(el('h3','GitHub Actions'),link('全部记录 ↗',base+'/actions'));actions.append(actionsHead);
  const note=el('p','最近 10 次运行 · 按工作流分组','meta reader-status-note');
  const runs=el('div'),site=el('div');
  actions.append(note,runs);
  const pagesHead=el('div',undefined,'reader-status-section-head');pagesHead.append(el('h3','GitHub Pages'));pages.append(pagesHead,site);
  root.append(actions,pages);body.append(root);
  const active=()=>root.isConnected&&visible()&&s.repo===repo;
  let timer:ReturnType<typeof setTimeout>|undefined;
  let polling=false;
  const stop=()=>{if(timer!==undefined)clearTimeout(timer);timer=undefined;};
  const dialog=body.closest('dialog');
  dialog?.addEventListener('close',stop,{once:true});
  function updateIndicator(state:'active'|'success'|'failure'|'neutral'|'unavailable',summary:string){
    s.repositoryStatus.set(repo,{state,summary,checkedAt:Date.now()});render();
  }
  function runRow(run:Run,latest:boolean){
    const row=el('div',undefined,latest?'reader-status-run reader-status-latest':'reader-status-run reader-status-older');
    const info=el('div');
    if(latest)info.append(el('strong',run.name));
    info.append(el('div',[run.head_branch||'未知分支',shortDate(run.updated_at)].filter(Boolean).join(' · '),'meta'));
    const state=stateOf(run),mark=el('span',labels[state]??state,'reader-run-state');mark.dataset.state=state;
    row.append(info,mark);
    if(Number.isSafeInteger(run.id)&&run.id>0){
      const details=link('详情 ↗',base+'/actions/runs/'+run.id);details.setAttribute('aria-label',run.name+' · '+(run.head_branch??'')+' · '+(labels[state]??state)+' · 运行详情');
      row.append(details);
    }
    return row;
  }
  function draw(data:Run[]){
    const expanded=new Set([...runs.querySelectorAll<HTMLDetailsElement>('details[open]')].map(d=>d.dataset.workflow));
    runs.replaceChildren();
    if(!data.length){runs.append(el('p','暂无工作流记录。','meta'));updateIndicator('neutral','暂无运行记录');return;}
    const groups=groupRuns(data),latest:Run[]=[];
    const activeCount=data.filter(running).length;
    for(const [key,group] of groups){
      const block=el('div',undefined,'reader-status-workflow');latest.push(group[0]);
      block.append(runRow(group[0],true));
      if(group.length>1){
        const details=document.createElement('details');details.dataset.workflow=key;details.open=expanded.has(key);
        const olderActive=group.slice(1).filter(running).length;
        details.append(el('summary','最近记录（'+(group.length-1)+'）'+(olderActive?' · '+olderActive+' 项运行中':''),'meta'));
        const history=el('div',undefined,'reader-status-history');for(const run of group.slice(1))history.append(runRow(run,false));details.append(history);block.append(details);
      }
      runs.append(block);
    }
    const failures=latest.filter(failed).length;
    updateIndicator(activeCount?'active':failures?'failure':latest.every(r=>stateOf(r)==='success')?'success':'neutral',
      [activeCount?activeCount+' 项未完成':'',failures?failures+' 个工作流最新运行失败':'',!activeCount&&!failures?'最近工作流状态已读取':''].filter(Boolean).join(' · '));
  }
  function schedule(){
    stop();
    const q=s.core.rateLimit;
    if(!polling||!active()||s.core.coolingDown||q&&q.reset>Date.now()/1000&&q.remaining<=8)return;
    timer=setTimeout(()=>{timer=undefined;if(!active())return;if(document.hidden){schedule();return;}void load(false);},60000);
  }
  async function load(includePages=true){
    if(refresh.disabled||!active())return;stop();refresh.disabled=true;
    if(!runs.children.length)runs.textContent='正在读取…';
    if(includePages&&!site.children.length)site.textContent='正在读取…';
    try{
      try{
        const data=await s.core.repositoryActions(repo);
        if(!active())return;
        polling=data.some(running);draw(data);
        note.textContent='最近 '+data.length+' 次运行 · 按工作流分组'+(polling?' · 运行中自动刷新':'');
      }catch(error){if(active()){
        polling=false;note.textContent='状态读取失败 · '+errorMessage(error);
        if(!runs.children.length)runs.textContent='暂时无法读取运行记录。';
        updateIndicator('unavailable','状态读取失败');
      }}
      if(!active()||!includePages)return;
      try{
        const data=await s.core.repositoryPages(repo);
        if(!active())return;
        pagesHead.querySelector('a')?.remove();pagesHead.append(link('打开网站 ↗',data.url));
        site.replaceChildren(el('p',data.url,'meta'));
        if(data.status)site.append(el('p',labels[data.status]??data.status,'meta'));
      }catch(error){if(active()){
        pagesHead.querySelector('a')?.remove();
        site.replaceChildren(el('p','未能读取 Pages 地址（可能未启用或无权读取）：'+errorMessage(error),'meta'),link('查看 Pages 设置 ↗',base+'/settings/pages'));
      }}
    }finally{if(active()){refresh.disabled=false;render();schedule();}}
  }
  refresh.onclick=()=>void load();void load();
}
