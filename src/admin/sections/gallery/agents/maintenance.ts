import { example, previewMock, confirmMock, backupMock, sampleCommit, scenarios, type Review } from './maintenance-mock.ts';
import { el, renderDifference } from './maintenance-render.ts';

export function mountMaintenance(root:HTMLElement){
  const get=<T extends HTMLElement=HTMLElement>(name:string)=>root.querySelector<T>('[data-'+name+']')!;
  const input=get<HTMLTextAreaElement>('plan'), file=get<HTMLInputElement>('file');
  const entry=get('entry'), reviewPanel=get('review'), result=get('result');
  let scenario:typeof scenarios[number]='success', review:Review|null=null, busy=false, errorText='';
  const buttons=[...root.querySelectorAll<HTMLButtonElement>('button')];
  function setBusy(value:boolean){busy=value;for(const b of buttons)b.disabled=value;input.disabled=value;file.disabled=value;root.setAttribute('aria-busy',String(value));}
  function show(panel:HTMLElement){entry.hidden=panel!==entry;reviewPanel.hidden=panel!==reviewPanel;result.hidden=panel!==result;}
  function reset(clear=false){review=null;errorText='';if(clear)input.value='';show(entry);input.focus();}
  function receipt(parent:HTMLElement,label:string,commit:string){parent.append(el('p',label+' · '+commit.slice(0,8)+'（模拟提交，不存在真实链接）','meta'));}
  function finish(status:string,message:string,before?:string,after?:string){
    const titles:Record<string,string>={'applied':'修改已完成','unchanged':'无需修改','invalid-plan':'校验失败','conflict':'存在冲突','review-stale':'审核已过期','backup-failed':'执行前备份失败','applied-backup-failed':'修改已完成，后备份失败','database-unconfirmed':'执行结果未知'};
    get('result-title').textContent=titles[status]??status;get('result-message').textContent=message;
    const receipts=get('receipts');receipts.replaceChildren();if(before)receipt(receipts,'执行前备份',before);if(after)receipt(receipts,'执行后备份',after);
    const isError=!['applied','unchanged'].includes(status);
    errorText=isError?JSON.stringify({status,message,baseCommit:sampleCommit,source:'模拟维护'},null,2):'';
    get('copy').hidden=!isError;get('retry').hidden=status!=='applied-backup-failed';get('next').textContent=isError?'返回录入':'完成';
    show(result);result.focus();
  }
  for(const button of root.querySelectorAll<HTMLButtonElement>('[data-example]'))button.addEventListener('click',()=>{
    if(busy)return;
    scenario=button.dataset.example as typeof scenario;reset();input.value=JSON.stringify(example(scenario),null,2);
  });
  get('import').addEventListener('click',()=>file.click());
  file.addEventListener('change',async()=>{
    if(busy||!file.files?.[0])return;
    try{input.value=await file.files[0].text();scenario='success';review=null;show(entry);}
    catch{finish('invalid-plan','无法读取文件。');}
    finally{file.value='';}
  });
  get('preview').addEventListener('click',()=>{
    if(busy)return;
    try{
      review=previewMock(JSON.parse(input.value),scenario);
      get('description').textContent=review.description;
      const d=review.difference.entities;
      get('summary').textContent='新增 '+d.filter(x=>!x.before).length+' 项 · 修改 '+(d.filter(x=>x.before&&x.after).length+Number(!!review.difference.home))+' 项 · 删除 '+d.filter(x=>!x.after).length+' 项';
      renderDifference(get('difference'),review);show(reviewPanel);get('description').setAttribute('tabindex','-1');get('description').focus();
    }catch(e){review=null;finish(scenario==='conflict'?'conflict':'invalid-plan',e instanceof Error?e.message:String(e));}
  });
  get('return').addEventListener('click',()=>reset());
  get('next').addEventListener('click',()=>{scenario='success';reset(true);});
  get('confirm').addEventListener('click',async()=>{
    if(busy||!review)return;setBusy(true);
    try{const r=await confirmMock(review,scenario);review=null;finish(r.status,r.message,r.before,r.after);}
    finally{setBusy(false);}
  });
  get('backup').addEventListener('click',async()=>{
    if(busy)return;setBusy(true);const status=get('backup-result');status.hidden=false;status.textContent='正在模拟备份…';
    try{const r=await backupMock();status.replaceChildren();receipt(status,'模拟备份成功',r.commit);}
    finally{setBusy(false);}
  });
  get('retry').addEventListener('click',async()=>{
    if(busy)return;setBusy(true);
    try{const r=await backupMock();finish('applied','模拟修改已完成，后备份重试成功。',sampleCommit,r.commit);}
    finally{setBusy(false);}
  });
  get('copy').addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText(errorText);get('copy').textContent='已复制';}
    catch{get('result-message').append(el('pre',errorText));}
  });
}
