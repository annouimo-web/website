import type { ReadingSession, Active } from '../app/session';
import { browseRepository, filterRepositories } from './repositories';
import { repositoryName, ownerName } from './links';
import { errorMessage, savePreferences } from './preferences';
import { mountRepositoryStatus } from './repository-status';
import { saveToken } from './credentials';
import type { AnnSelect } from '../../../../../shared/design/controls/agents/select';

// 设置和打开仓库共用一个原生 dialog；会改变仓库的操作交给应用统一处理。
export function mountDialogs(root:HTMLElement,s:ReadingSession,actions:{
 run:(work:(active:Active)=>Promise<void>)=>Promise<void>;
 render:(animate?:boolean)=>void;followPath:(path:string)=>boolean;accessChanged:()=>void;
}){
 const $=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
 const {core,settings}=s;
 const button=(label:string,action:()=>void)=>{
   const button=document.createElement('button');button.type='button';button.className='ann-button';button.textContent=label;button.onclick=action;return button;
 };
 const dialog = $<HTMLDialogElement>('[data-panel]');
 const panelBody = $('[data-panel-body]');
 function panel(title: string) {
  $('#reader-panel-title').textContent = title;
  panelBody.replaceChildren();
  if (!dialog.open) dialog.showModal();
  return panelBody;
 }
 function field(label: string, placeholder = '', type = 'text') {
  const wrapper = document.createElement('label');
  wrapper.textContent = label;
  const input = document.createElement('input');
  input.type = type;
  input.placeholder = placeholder;
  wrapper.append(input);
  return { wrapper, input };
 }
 function message(parent: HTMLElement, text: string) {
  const p = document.createElement('p');
  p.textContent = text;
  parent.append(p);
  return p;
 }
 function mutation(work: (isCurrent: () => boolean) => Promise<void>) {
  dialog.close();
  void actions.run(work);
 }

 // 添加阅读来源：直接阅读与长期关注是独立操作；关注不会切换阅读现场。
 function showOpen(){
  const body=panel('添加阅读来源');
  const mode=document.createElement('div');mode.className='reader-source-modes';mode.setAttribute('role','group');mode.setAttribute('aria-label','添加方式');
  const repoMode=button('打开仓库',()=>draw('repo')),ownerMode=button('关注所有者',()=>draw('owner'));
  mode.append(repoMode,ownerMode);body.append(mode);
  const content=document.createElement('div');body.append(content);
  const drafts={repo:'',owner:''};
  function draw(kind:'repo'|'owner'){
    content.replaceChildren();
    repoMode.setAttribute('aria-pressed',String(kind==='repo'));ownerMode.setAttribute('aria-pressed',String(kind==='owner'));
    const isRepo=kind==='repo';
    const {wrapper,input}=field(isRepo?'仓库':'关注所有者',isRepo?'owner/repository':'GitHub 组织或账户');
    input.value=drafts[kind];input.autocomplete='off';input.spellcheck=false;
    input.oninput=()=>{drafts[kind]=input.value;};
    const form=document.createElement('form');form.className='reader-open-form';
    const controls=document.createElement('div');controls.className='reader-open-actions';
    const submit=button(isRepo?'打开':'关注',()=>{});submit.type='submit';submit.dataset.variant='primary';
    const cancel=button('取消',()=>dialog.close());cancel.dataset.variant='quiet';
    const help=message(form,isRepo?'直接打开公开仓库，不添加关注。':'关注后可在仓库选择器切换该所有者；不改变当前阅读。');help.className='meta';
    form.prepend(wrapper);controls.append(cancel,submit);form.append(controls);content.append(form);
    const feedback=message(content,'');feedback.className='reader-open-feedback';feedback.setAttribute('role','status');
    form.onsubmit=async event=>{
      event.preventDefault();
      if(submit.disabled)return;
      try{
        if(isRepo){const repo=repositoryName(input.value,true);mutation(active=>browseRepository(s,repo,active,{repo}));return;}
        const target=ownerName(input.value);
        if(settings.owners.includes(target)){feedback.textContent='已关注 '+target+'。';return;}
        submit.disabled=repoMode.disabled=ownerMode.disabled=true;
        await core.listRepositories(target);
        if(!form.isConnected||!dialog.open)return;
        if(!settings.owners.includes(target))settings.owners.push(target);
        savePreferences(settings);actions.render();dialog.close();s.notice('已关注 '+target+'。');
      }catch(error){feedback.textContent=errorMessage(error);}
      finally{submit.disabled=repoMode.disabled=ownerMode.disabled=false;}
    };
    input.focus();
  }
  draw('repo');
 }

 // 关注前先确认能读取公开仓库列表，只添加到名单，不切换仓库。
 // 清除缓存只影响 Core 中已下载的公开内容，不删除阅读设置。
 function showSettings(refreshMetadata=true) {
  const {owner,repo}=s;
  const body=panel('Reader 设置');
  const section=(title:string)=>{
    const el=document.createElement('section');el.className='reader-settings-section';
    const h=document.createElement('h3');h.textContent=title;el.append(h);body.append(el);return el;
  };
  const row=(parent:HTMLElement,text:string)=>{
    const el=document.createElement('div');el.className='ann-setting-row';
    const label=document.createElement('span');label.textContent=text;el.append(label);parent.append(el);return el;
  };
  const icon=(label:string,shape:string,action:()=>void)=>{
    const el=button('',action);el.dataset.variant='icon';el.title=label;el.setAttribute('aria-label',label);
    el.innerHTML='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">'+shape+'</svg>';
    return el;
  };
  const feedback=document.createElement('p');feedback.className='reader-settings-feedback';feedback.setAttribute('role','status');
  const access=section('GitHub 访问');
  const modeRow=row(access,'匿名访问'),mode=modeRow.firstElementChild as HTMLElement;
  const configure=button('配置 Token',()=>{setEditor(tokenEditor.hidden);});
  configure.dataset.variant='quiet';configure.setAttribute('aria-expanded','false');
  const remove=button('移除 Token',()=>void changeToken(''));remove.dataset.variant='quiet';
  modeRow.append(configure,remove);
  const quotaRow=row(access,''),quota=quotaRow.firstElementChild as HTMLElement;
  quotaRow.classList.add('reader-quota-row');quota.setAttribute('data-reader-quota','');quota.setAttribute('aria-label','剩余请求额度');
  const reset=document.createElement('span');reset.className='meta';quotaRow.append(reset);
  const quotaRefresh=icon('刷新额度','<path d="M20 7v5h-5M4 17v-5h5M5 9a8 8 0 0 1 14-3l1 6M4 12l1 6a8 8 0 0 0 14-3"/>',async()=>{
    quotaRefresh.disabled=configure.disabled=remove.disabled=true;
    try{await core.refreshRateLimit();accessFeedback.textContent='';}
    catch(error){accessFeedback.textContent=errorMessage(error);}
    finally{drawAccess();quotaRefresh.disabled=configure.disabled=remove.disabled=false;}
  });quotaRow.append(quotaRefresh);
  const quotaProgress=document.createElement('progress');quotaProgress.className='reader-setting-progress';quotaProgress.setAttribute('aria-label','剩余请求额度比例');access.append(quotaProgress);
  const tokenEditor=document.createElement('div');tokenEditor.id='reader-token-editor';tokenEditor.hidden=true;access.append(tokenEditor);
  configure.setAttribute('aria-controls',tokenEditor.id);
  const tokenForm=document.createElement('form'),tokenInput=document.createElement('input'),apply=button('验证并启用',()=>{});
  tokenInput.type='password';tokenInput.autocomplete='off';tokenInput.spellcheck=false;tokenInput.setAttribute('aria-label','GitHub Token');
  apply.type='submit';tokenForm.append(tokenInput,apply);tokenEditor.append(tokenForm);
  tokenForm.onsubmit=event=>{event.preventDefault();const token=tokenInput.value.trim();if(token)void changeToken(token);};
  const explanation=message(tokenEditor,'凭证仅保存在当前浏览器。请使用无额外权限、仅公开仓库读取的 Token。');explanation.className='meta';
  const create=document.createElement('a');create.href='https://github.com/settings/personal-access-tokens/new';create.target='_blank';create.rel='noopener noreferrer';create.textContent='创建 GitHub Token ↗';explanation.append(' ',create);
  const accessFeedback=message(access,'');accessFeedback.className='reader-settings-feedback';accessFeedback.setAttribute('role','status');
  function setEditor(open:boolean){
    tokenEditor.hidden=!open;configure.setAttribute('aria-expanded',String(open));
    if(open)tokenInput.focus();else{tokenInput.value='';configure.focus({preventScroll:true});}
  }
  function drawAccess(){
    mode.textContent=core.authenticated?'Token 认证':'匿名访问';
    configure.textContent=core.authenticated?'更换 Token':'配置 Token';
    const rate=core.rateLimit,fresh=rate&&rate.reset>Date.now()/1000;
    quota.textContent=fresh?rate.remaining.toLocaleString()+' / '+rate.limit.toLocaleString():'剩余额度未知';
    reset.textContent=fresh?new Date(rate.reset*1000).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+' 重置'+(core.coolingDown?' · 暂停新请求':''):(core.coolingDown?'新请求暂时停止':'');
    quotaProgress.hidden=!fresh;
    if(fresh){quotaProgress.max=rate.limit;quotaProgress.value=rate.remaining;}
    remove.hidden=!core.authenticated;tokenInput.placeholder=core.authenticated?'输入新 Token':'Personal Access Token';apply.textContent=core.authenticated?'验证并更换':'验证并启用';
  }
  let changing=false;
  async function changeToken(token:string){
    if(changing)return;
    changing=true;apply.disabled=remove.disabled=quotaRefresh.disabled=configure.disabled=true;
    try{
      await core.setToken(token);
      const persisted=saveToken(token);
      setEditor(false);drawAccess();actions.accessChanged();
      accessFeedback.textContent=persisted?(token?'Token 已启用并保存在此浏览器。':'已移除 Token，恢复匿名访问。'):'认证已切换，但无法更新浏览器存储。';
    }catch(error){accessFeedback.textContent=errorMessage(error);}
    finally{changing=false;apply.disabled=remove.disabled=quotaRefresh.disabled=configure.disabled=false;}
  }
  drawAccess();
  const following=section('关注的所有者');
  const ownerList=document.createElement('div');ownerList.className='reader-setting-list';ownerList.setAttribute('data-owner-list','');following.append(ownerList);
  function drawOwners(){
    ownerList.replaceChildren();
    for(const item of settings.owners){
      row(ownerList,item).append(icon('取消关注 '+item,'<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>',()=>{s.unfollow(item);actions.render();drawOwners();}));
    }
  }
  drawOwners();
  const ownerHint=message(following,'通过仓库选择器中的添加入口关注新的所有者。');ownerHint.className='meta';
  const display=section('仓库显示'),archive=field('显示已归档仓库','','checkbox');
  archive.input.checked=settings.archived;
  archive.wrapper.className='reader-archive-option';display.append(archive.wrapper);
  const repoList=document.createElement('div');repoList.className='reader-setting-list';repoList.setAttribute('data-repo-list','');
  function drawRepos(){
    repoList.replaceChildren();
    for(const item of filterRepositories(s.repos,settings.archived)){
      const name=item.fullName.split('/')[1],hidden=settings.hidden.includes(item.fullName);
      const el=row(repoList,name+(item.archived?' · 已归档':''));
      el.classList.toggle('reader-setting-hidden',hidden);
      const toggle=icon((hidden?'显示 ':'隐藏 ')+name,hidden?'<path d="M3 3l18 18M10 5c6-1 10 7 10 7a15 15 0 0 1-3 4M7 7a17 17 0 0 0-3 5s4 7 8 7c1 0 2 0 3-1"/>':'<path d="M3 12s3-7 9-7 9 7 9 7-3 7-9 7-9-7-9-7z"/><circle cx="12" cy="12" r="3"/>',()=>{
        settings.hidden=settings.hidden.filter(v=>v!==item.fullName);if(!hidden)settings.hidden.push(item.fullName);
        savePreferences(settings);actions.render();drawRepos();
      });toggle.setAttribute('aria-pressed',String(!hidden));el.append(toggle);
    }
  }
  archive.input.onchange=()=>{settings.archived=archive.input.checked;savePreferences(settings);actions.render();drawRepos();};
  if(owner){
    const heading=row(display,owner);heading.classList.add('meta');
    const refresh=icon('刷新仓库列表','<path d="M20 7v5h-5M4 17v-5h5M5 9a8 8 0 0 1 14-3l1 6M4 12l1 6a8 8 0 0 0 14-3"/>',async()=>{
      refresh.disabled=true;feedback.textContent='正在刷新仓库列表…';
      try{const items=await core.listRepositories(owner,true);if(s.owner!==owner||!display.isConnected)return;s.repos=items;drawRepos();actions.render();feedback.textContent='';}
      catch(error){feedback.textContent=errorMessage(error);}finally{refresh.disabled=false;}
    });heading.append(refresh);display.append(repoList);drawRepos();
    // 设置打开时刷新可变仓库元数据，不改变固定阅读快照。
    if(refreshMetadata&&!core.coolingDown)refresh.click();
  }
  const cache=section('缓存'),usage=row(cache,''),value=usage.firstElementChild as HTMLElement;
  const ratio=document.createElement('span');ratio.className='meta';usage.append(ratio);
  const format=(bytes:number)=>bytes>=1024*1024?(bytes/1024/1024).toFixed(2).replace(/\.00$/,'')+' MiB':Math.ceil(bytes/1024)+' KiB';
  const limit=document.createElement('progress');limit.max=core.cache.capacity;limit.value=0;limit.setAttribute('aria-label','缓存容量使用比例');limit.className='reader-setting-progress';cache.append(limit);
  const age=document.createElement('div');age.className='reader-cache-age';cache.append(age);
  const template=$<HTMLTemplateElement>('[data-cache-age-template]');
  const days=template.content.querySelector<AnnSelect>('ann-select')!.cloneNode(true) as AnnSelect;
  age.append(days);
  const dayTrigger=days.querySelector<HTMLButtonElement>('.ann-select-trigger')!;
  const oldInfo=document.createElement('span');oldInfo.className='meta';oldInfo.setAttribute('data-cache-old','');age.append(oldInfo);
  const cacheFeedback=message(cache,'');cacheFeedback.className='reader-settings-feedback';cacheFeedback.setAttribute('role','status');
  const cutoff=()=>Date.now()-Number(days.value)*86400000;
  const clean=button('清理旧缓存',()=>void clear(async()=>{const bytes=await core.cache.clearBefore(cutoff());cacheFeedback.textContent='已释放 '+format(bytes)+'。';}));
  clean.dataset.variant='quiet';clean.disabled=true;age.append(clean);
  let cacheBusy=false,inspection=0;
  async function updateUsage(){
    const run=++inspection;clean.disabled=true;
    try{
      const [bytes,old]=await Promise.all([core.cache.usage(),core.cache.usageBefore(cutoff())]);
      if(run!==inspection)return;
      value.textContent=format(bytes)+' / '+format(core.cache.capacity);ratio.textContent=(bytes/core.cache.capacity*100).toFixed(1)+'%';limit.value=bytes;
      oldInfo.textContent='预计可释放 '+format(old);clean.disabled=cacheBusy||old===0;
    }catch{if(run===inspection){value.textContent='不可用';oldInfo.textContent='无法统计旧缓存。';}}
  }
  async function clear(action:()=>Promise<void>){
    if(cacheBusy)return;cacheBusy=true;clean.disabled=all.disabled=dayTrigger.disabled=true;if(one)one.disabled=true;
    try{await action();}
    catch(error){cacheFeedback.textContent=errorMessage(error);}
    finally{cacheBusy=false;all.disabled=dayTrigger.disabled=false;if(one)one.disabled=false;await updateUsage();}
  }
  days.addEventListener('change',()=>void updateUsage());
  const controls=document.createElement('div');controls.className='reader-cache-actions';
  const all=button('清除全部缓存',()=>void clear(()=>core.cache.clear()));all.dataset.variant='quiet';controls.append(all);
  const one=repo?button('清除当前仓库缓存',()=>void clear(()=>core.cache.clearRepository(repo))):undefined;
  if(one){one.dataset.variant='quiet';controls.prepend(one);}
  cache.append(controls);void updateUsage();
  body.append(feedback);
 }

 $('[data-panel-close]').onclick=()=>dialog.close();
 const showStatus=()=>{if(s.repo)mountRepositoryStatus(panel('工程状态'),s,()=>dialog.open&&$('#reader-panel-title').textContent==='工程状态',actions.render);};
 return {showOpen,showSettings,showStatus,get open(){return dialog.open;}};
}
