import { json } from './http.ts';

type Env = { ADMIN_ORIGIN:string; WEBSITE_DEPLOY_HOOK?:string };
type Http = typeof fetch;
const publicSite = 'https://www.annouimo.com';
const api = 'https://api.github.com/repos/annouimo-web/';
const sha = (value:unknown):string|null => typeof value==='string' && /^[a-f0-9]{40}$/i.test(value) ? value : null;

// Workers 旧兼容日期不支持 redirect:'error'；manual + 非 2xx 拒绝同样阻止重定向。
async function read(url:string,http:Http) {
  const response=await http(url,{headers:{Accept:'application/json','User-Agent':'Annouimo-Admin'},cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error('读取失败');
  return await response.json() as Record<string,unknown>;
}
async function deployed(http:Http) {
  try {
    const value=await read(publicSite+'/build-info.json',http);
    const website=sha(value.website),writing=sha(value.writing),notes=sha(value.notes);
    const builtAt=typeof value.builtAt==='string'&&Number.isFinite(Date.parse(value.builtAt))?value.builtAt:null;
    return website&&writing&&builtAt?{website,writing,notes,builtAt}:null;
  }catch{return null;}
}
async function latest(repo:'website'|'writing'|'notes',http:Http) {
  try{return sha((await read(api+repo+'/commits/main',http)).sha);}catch{return null;}
}
function hookUrl(secret?:string) {
  try{
    const url=new URL(secret??'');
    // 只接受 Cloudflare Workers Builds 的凭据地址，不允许客户端指定目标或重定向。
    if(url.origin==='https://api.cloudflare.com'&&!url.username&&!url.password&&!url.search&&!url.hash&&/^\/client\/v4\/workers\/builds\/deploy_hooks\/[A-Za-z0-9_-]+$/.test(url.pathname))return url.href;
  }catch{}
  return null;
}

// 调用者先验证 Access 身份；这里独立约束写操作的来源和目标。
export async function deployment(request:Request,env:Env,http:Http=fetch) {
  const path=new URL(request.url).pathname;
  const hook=hookUrl(env.WEBSITE_DEPLOY_HOOK);
  if(path==='/api/deployment/status'){
    if(request.method!=='GET')return json({message:'方法不允许'},405);
    const [current,website,writing,notes]=await Promise.all([deployed(http),latest('website',http),latest('writing',http),latest('notes',http)]);
    return json({current,latest:{website,writing,notes},configured:!!hook});
  }
  if(path!=='/api/deployment/trigger')return json({message:'接口不存在'},404);
  if(request.method!=='POST')return json({message:'方法不允许'},405);
  if(request.headers.get('Origin')!==env.ADMIN_ORIGIN||request.headers.get('X-Deploy-Request')!=='1')
    return json({message:'请求来源不允许'},403);
  if(!hook)return json({message:'尚未配置有效的公开站 Deploy Hook'},503);
  try{
    const response=await http(hook,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(12000)});
    if(!response.ok)return json({message:'Cloudflare 未确认构建请求，请先核对构建记录。'},502);
    const data=await response.json() as {success?:boolean;result?:{build_uuid?:string;already_exists?:boolean;status?:string}};
    const result=data.result;
    if(data.success!==true||!result||typeof result.build_uuid!=='string'||! /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(result.build_uuid))
      return json({message:'构建响应无法核实，请先查看 Cloudflare 构建记录。'},502);
    // 接受请求不代表部署成功；不要在异常时自动重试生产构建。
    return json({buildId:result.build_uuid,alreadyExists:result.already_exists===true},202);
  }catch{return json({message:'未能确认构建请求结果，请先检查 Cloudflare 构建记录，不要直接重试。'},502);}
}
