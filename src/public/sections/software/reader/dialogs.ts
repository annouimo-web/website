import { searchPaths } from '@annouimo-web/reader';
import type { ReadingSession, Active } from './session';
import { browseOwner, browseRepository } from './repositories';
import { repositoryName } from './links';
import { errorMessage, savePreferences } from './preferences';

// 设置和路径搜索共用一个原生 dialog；会改变仓库的操作交给应用统一处理。
export function mountDialogs(root:HTMLElement,s:ReadingSession,actions:{
 run:(work:(active:Active)=>Promise<void>)=>Promise<void>;
 render:(animate?:boolean)=>void;followPath:(path:string)=>boolean;
}){
 const $=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
 const {core,settings}=s;
 const button=(label:string,action:()=>void)=>{
   const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=action;return button;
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
 function showSettings() {
  const {owner,repo,repos}=s;
  const body = panel('Reader 设置');
  const { wrapper, input } = field('关注所有者', 'GitHub 组织或账户');
  const form = document.createElement('form');
  const add = button('关注', () => {});
  add.type = 'submit';
  const feedback = message(body, '');
  feedback.setAttribute('role', 'status');
  form.append(wrapper, add);
  body.prepend(form);
  form.onsubmit = async event => {
   event.preventDefault();
   const target = input.value.trim().toLowerCase();
   if (!/^[\w-]+$/.test(target)) { feedback.textContent = '请输入 GitHub 登录名。'; return; }
   add.disabled = true;
   try {
    await core.listRepositories(target);
    if (!form.isConnected || !dialog.open) return;
    if (!settings.owners.includes(target)) settings.owners.push(target);
    savePreferences(settings);
    actions.render();showSettings();
   } catch (error) { feedback.textContent = errorMessage(error); }
   finally { add.disabled = false; }
  };
  for (const item of settings.owners) {
   body.append(button('取消关注 ' + item, () => {
    s.unfollow(item);
    actions.render();showSettings();
   }));
  }
  const archive = field('显示已归档仓库', '', 'checkbox');
  archive.input.checked = settings.archived;
  archive.input.onchange = () => {
   settings.archived = archive.input.checked;
   savePreferences(settings);
   actions.render();
  };
  if (owner) body.append(archive.wrapper, button('刷新仓库列表', () => mutation(active => browseOwner(s,owner, active, true))));
  const visible = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = '隐藏仓库 · ' + owner;
  visible.append(legend);
  for (const item of repos) {
   const hidden = field(item.fullName.split('/')[1], '', 'checkbox');
   hidden.input.checked = settings.hidden.includes(item.fullName);
   hidden.input.onchange = () => {
    settings.hidden = settings.hidden.filter(value => value !== item.fullName);
    if (hidden.input.checked) settings.hidden.push(item.fullName);
    savePreferences(settings);
    actions.render();
   };
   visible.append(hidden.wrapper);
  }
  if (repos.length) body.append(visible);
  const usage = message(body, '正在检查缓存占用…');
  const updateUsage = async () => {
   try { usage.textContent = '公开内容缓存 · ' + Math.ceil(await core.cache.usage() / 1024).toLocaleString() + ' KiB'; }
   catch { usage.textContent = '暂时无法读取缓存占用'; }
  };
  void updateUsage();
  const clear = (action: () => Promise<void>) => async () => {
   try { await action(); await updateUsage(); }
   catch (error) { feedback.textContent = errorMessage(error); }
  };
  body.append(button('清除全部缓存', clear(() => core.cache.clear())));
  if (repo) body.append(button('清除此仓库缓存', clear(() => core.cache.clearRepository(repo))));
 }

 // 在当前目录快照中搜索文件名或路径，不额外请求 GitHub。
 // 比较时也能找到已删除的文件；最多显示前 100 项。
 function showSearch() {
  if (!s.snapshot) return;
  const fixed = s.navigationSnapshot??s.snapshot;
  const body = panel('路径搜索');
  const { wrapper, input } = field('文件名或路径');
  const results = document.createElement('div');
  results.className = 'reader-results';
  body.append(wrapper, results);
  input.oninput = () => {
   const hits = searchPaths(fixed, input.value);
   results.replaceChildren();
   if (input.value.trim()) message(results, hits.length + ' 项' + (hits.length > 100 ? ' · 显示前 100 项' : ''));
   for (const hit of hits.slice(0, 100)) results.append(button(hit.path, () => {
    if (actions.followPath(hit.path)) dialog.close();
   }));
  };
  input.focus();
 }


 $('[data-panel-close]').onclick=()=>dialog.close();
 return {showOpen,showSettings,showSearch,get open(){return dialog.open;}};
}
