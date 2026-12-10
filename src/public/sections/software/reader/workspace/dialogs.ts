import type { ReadingSession, Active } from '../app/session';
import { browseRepository, filterRepositories } from './repositories';
import { repositoryName } from './links';
import { errorMessage, savePreferences } from './preferences';

// 设置和打开仓库共用一个原生 dialog；会改变仓库的操作交给应用统一处理。
export function mountDialogs(root:HTMLElement,s:ReadingSession,actions:{
 run:(work:(active:Active)=>Promise<void>)=>Promise<void>;
 render:(animate?:boolean)=>void;followPath:(path:string)=>boolean;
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

 // 用独立弹窗打开仓库，接受 GitHub 仓库主页地址或 owner/repository。
 // 打开失败时保留原有阅读。
 function showOpen() {
  const body=panel('打开仓库');
  const {wrapper,input}=field('仓库','https://github.com/owner/repository');
  const form=document.createElement('form'),open=button('打开',()=>{});
  open.type='submit';form.append(wrapper,open);body.append(form);
  const feedback=message(body,'');feedback.setAttribute('role','status');
  form.onsubmit=event=>{
   event.preventDefault();
   try{
    const repo=repositoryName(input.value,true);
    mutation(active=>browseRepository(s,repo,active,{repo}));
   }catch(error){feedback.textContent=errorMessage(error);}
  };
  input.focus();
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
  const following=section('关注的所有者');
  for(const item of settings.owners){
    row(following,item).append(icon('取消关注 '+item,'<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>',()=>{s.unfollow(item);actions.render();showSettings(false);}));
  }
  const form=document.createElement('form'),input=document.createElement('input'),add=button('添加',()=>{});
  input.placeholder='GitHub 组织或账户';input.setAttribute('aria-label','关注所有者');add.type='submit';
  form.append(input,add);following.append(form);
  form.onsubmit=async event=>{
    event.preventDefault();
    const target=input.value.trim().toLowerCase();
    if(!/^[\w-]+$/.test(target)){feedback.textContent='请输入 GitHub 登录名。';return;}
    add.disabled=true;
    try{await core.listRepositories(target);if(!form.isConnected||!dialog.open)return;
      if(!settings.owners.includes(target))settings.owners.push(target);
      savePreferences(settings);actions.render();showSettings(false);
    }catch(error){feedback.textContent=errorMessage(error);}finally{add.disabled=false;}
  };
  const display=section('仓库显示'),archive=field('显示已归档仓库','','checkbox');
  archive.wrapper.className='ann-switch';archive.input.className='ann-switch-input';archive.input.checked=settings.archived;
  const archiveRow=row(display,'显示已归档仓库');
  archive.input.setAttribute('aria-label','显示已归档仓库');archiveRow.append(archive.input);
  const repoList=document.createElement('div');repoList.className='reader-repo-list';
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
    if(refreshMetadata)refresh.click();
  }
  const cache=section('缓存'),usage=row(cache,'公开内容缓存'),value=document.createElement('span');value.className='meta';usage.append(value);
  async function updateUsage(){
    try{const bytes=await core.cache.usage();value.textContent=bytes>=1024*1024?(bytes/1024/1024).toFixed(2)+' MiB':Math.ceil(bytes/1024)+' KiB';}
    catch{value.textContent='不可用';}
  }
  void updateUsage();
  const clear=(action:()=>Promise<void>)=>async()=>{try{await action();await updateUsage();}catch(error){feedback.textContent=errorMessage(error);}};
  const all=button('清除全部缓存',clear(()=>core.cache.clear()));all.dataset.variant='quiet';cache.append(all);
  if(repo){const one=button('清除当前仓库缓存',clear(()=>core.cache.clearRepository(repo)));one.dataset.variant='quiet';cache.prepend(one);}
  body.append(feedback);
 }

 $('[data-panel-close]').onclick=()=>dialog.close();
 return {showOpen,showSettings,get open(){return dialog.open;}};
}
