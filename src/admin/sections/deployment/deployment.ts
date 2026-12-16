type Versions={current:{website:string;writing:string;notes:string|null;builtAt:string}|null;latest:{website:string|null;writing:string|null;notes:string|null};configured:boolean};
const mock:Versions={current:{website:'1'.repeat(40),writing:'2'.repeat(40),notes:'4'.repeat(40),builtAt:'2026-12-10T08:00:00Z'},latest:{website:'1'.repeat(40),writing:'3'.repeat(40),notes:'4'.repeat(40)},configured:true};

export function mountDeployment(root:HTMLElement){
  const $=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
  const preview=root.dataset.preview==='true',refresh=$<HTMLButtonElement>('[data-refresh]'),trigger=$<HTMLButtonElement>('[data-trigger]'),confirm=$<HTMLDialogElement>('[data-confirm]'),submit=$<HTMLButtonElement>('[data-submit]'),feedback=$('[data-feedback]');
  let ready=false,busy=false;
  function sync(){trigger.disabled=!ready||busy;refresh.disabled=busy;submit.disabled=busy;}
  async function api(path:string,init?:RequestInit){
    const response=await fetch('/api/deployment/'+path,{cache:'no-store',...init});
    const data=await response.json();
    if(!response.ok)throw Error(typeof data.message==='string'?data.message:'请求失败');
    return data;
  }
  async function load(){
    busy=true;sync();
    try{
      const data:Versions=preview?mock:await api('status');
      ready=data.configured;
      for(const key of ['website','writing','notes'] as const){
        const current=data.current?.[key],latest=data.latest[key];
        const before=$('[data-current-'+key+']'),after=$('[data-latest-'+key+']');
        for(const [cell,value] of [[before,current],[after,latest]] as const){
          cell.textContent=value?.slice(0,7)??'未知';cell.title=value??'';
        }
        after.toggleAttribute('data-different',!!current&&!!latest&&current!==latest);
      }
      const time=$<HTMLTimeElement>('[data-built-at]');time.dateTime=data.current?.builtAt??'';
      time.textContent=data.current?new Date(data.current.builtAt).toLocaleString():'未知';
      const keys=['website','writing','notes'] as const;
      const known=!!data.current&&keys.every(key=>!!data.current?.[key]&&!!data.latest[key]);
      const differs=keys.some(key=>!!data.current?.[key]&&!!data.latest[key]&&data.current[key]!==data.latest[key]);
      $('[data-version-status]').textContent=!ready?'尚未配置 Deploy Hook':differs?'源版本与当前部署不同':!known?'部分版本信息无法读取；可按需部署':'源版本与当前部署一致';
    }catch{
      ready=false;$('[data-version-status]').textContent='无法读取部署状态，请刷新重试。';
    }finally{busy=false;sync();}
  }
  refresh.onclick=()=>void load();
  trigger.onclick=()=>{if(ready&&!busy)confirm.showModal();};
  $('[data-cancel]').onclick=()=>confirm.close();
  submit.onclick=async()=>{
    if(!ready||busy)return;
    busy=true;sync();confirm.close();feedback.textContent='正在提交构建请求…';
    try{
      const result=preview?{buildId:'preview'}:await api('trigger',{method:'POST',headers:{'X-Deploy-Request':'1'}});
      feedback.textContent=preview?'模拟：构建请求已接受，未触发生产构建。':(result.alreadyExists?'已有待完成的构建。':'构建请求已接受，尚未确认发布成功。')+'构建 ID：'+result.buildId+'。请查看 Cloudflare 构建记录，或稍后刷新版本状态。';
    }catch(error){feedback.textContent=error instanceof Error?error.message:'无法确认构建请求，请检查 Cloudflare。';}
    finally{busy=false;sync();}
  };
  void load();
}
