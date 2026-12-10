import type {ReadingSession} from '../app/session';
import {errorMessage} from './preferences';

const el=(tag:string,text?:string,cls?:string)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
const link=(label:string,url:string)=>{const node=document.createElement('a');node.textContent=label;node.href=url;node.target='_blank';node.rel='noopener noreferrer';return node;};
const labels:Record<string,string>={success:'成功',failure:'失败',cancelled:'已取消',skipped:'已跳过',neutral:'中性',timed_out:'超时',action_required:'需处理',in_progress:'运行中',queued:'排队中',waiting:'等待中',requested:'已请求',pending:'待处理',completed:'已完成',built:'已发布',building:'构建中',errored:'构建失败'};
export function mountRepositoryStatus(body:HTMLElement,s:ReadingSession,visible:()=>boolean,render:()=>void){
  const repo=s.repo,base='https://github.com/'+repo;
  const root=el('div',undefined,'reader-status-view'),head=el('div',undefined,'reader-status-head');
  head.append(el('span',repo,'meta'));
  const refresh=document.createElement('button');refresh.type='button';refresh.className='ann-button';refresh.dataset.variant='quiet';refresh.textContent='刷新';head.append(refresh);root.append(head);
  const actions=el('section'),pages=el('section');
  actions.append(el('h3','GitHub Actions'));pages.append(el('h3','GitHub Pages'));
  const runs=el('div'),site=el('div');
  actions.append(runs,link('查看全部构建记录 ↗',base+'/actions'));
  pages.append(site,link('查看 Pages 设置 ↗',base+'/settings/pages'));
  root.append(actions,pages);body.append(root);
  const active=()=>root.isConnected&&visible()&&s.repo===repo;
  async function load(){
    if(refresh.disabled)return;refresh.disabled=true;
    runs.textContent=site.textContent='正在读取…';
    try{
      try{
        const data=await s.core.repositoryActions(repo);
        if(!active())return;
        runs.replaceChildren();
        if(!data.length)runs.append(el('p','暂无工作流记录。','meta'));
        for(const run of data){
          const row=el('div',undefined,'reader-status-run');
          const info=el('div'),name=el('strong',run.name);
          info.append(name,el('div',[run.head_branch,Number.isFinite(Date.parse(run.updated_at))?new Date(run.updated_at).toLocaleString():null].filter(Boolean).join(' · '),'meta'));
          const state=run.conclusion||run.status;const mark=el('span',labels[state]??state,'reader-run-state');mark.dataset.state=state;
          row.append(info,mark);
          if(Number.isSafeInteger(run.id)&&run.id>0)row.append(link('查看 ↗',base+'/actions/runs/'+run.id));
          runs.append(row);
        }
      }catch(error){if(active())runs.textContent=errorMessage(error);}
      if(!active())return;
      try{
        const data=await s.core.repositoryPages(repo);
        if(!active())return;
        site.replaceChildren(link(data.url,data.url));
        if(data.status)site.append(el('p',labels[data.status]??data.status,'meta'));
      }catch(error){if(active())site.textContent='未能读取 Pages 地址：'+errorMessage(error)+'（可能未启用或无权读取）';}
    }finally{if(active()){refresh.disabled=false;render();}}
  }
  refresh.onclick=()=>void load();void load();
}
