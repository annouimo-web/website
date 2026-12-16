import assert from 'node:assert/strict';
import {test} from 'node:test';
import {deployment} from '../../workers/deployment.ts';
const origin='https://admin.annouimo.com',env={ADMIN_ORIGIN:origin,WEBSITE_DEPLOY_HOOK:'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/mock-secret'};
const req=(path,method='GET',headers={})=>new Request(origin+'/api/deployment/'+path,{method,headers});
const post=()=>req('trigger','POST',{Origin:origin,'X-Deploy-Request':'1'});
test('GET reports independent deployed and source versions without disclosing hook',async()=>{
  const result=await deployment(req('status'),env,async url=>Response.json(String(url).includes('build-info')?{website:'1'.repeat(40),writing:'2'.repeat(40),notes:'4'.repeat(40),builtAt:'2026-12-10T00:00:00Z'}:{sha:'3'.repeat(40)}));
  const body=await result.json();
  assert.equal(body.current.writing,'2'.repeat(40));assert.equal(body.current.notes,'4'.repeat(40));assert.equal(body.latest.notes,'3'.repeat(40));assert.equal(body.latest.website,'3'.repeat(40));assert.equal(body.configured,true);
  assert.ok(!JSON.stringify(body).includes('mock-secret'));
});
test('trigger rejects wrong method, origin, missing header and invalid/missing hook without outbound calls',async()=>{
  const noFetch=async()=>{assert.fail('unexpected fetch');};
  for(const request of [req('trigger'),req('trigger','POST',{Origin:'https://other.example','X-Deploy-Request':'1'}),req('trigger','POST',{Origin:origin})])
    assert.ok([403,405].includes((await deployment(request,env,noFetch)).status));
  for(const secret of [undefined,'https://example.com/','https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/a?x=1'])
    assert.equal((await deployment(post(),{...env,WEBSITE_DEPLOY_HOOK:secret},noFetch)).status,503);
});
test('trigger sends one POST; accepted result is not deployment success',async()=>{
  let calls=0;const id='12345678-1234-1234-1234-123456789abc';
  const response=await deployment(post(),env,async(url,init)=>{
    calls++;assert.equal(url,env.WEBSITE_DEPLOY_HOOK);assert.equal(init.method,'POST');assert.equal(init.redirect,'manual');
    return Response.json({success:true,result:{build_uuid:id,already_exists:false,status:'queued'}});
  });
  assert.equal(response.status,202);assert.deepEqual(await response.json(),{buildId:id,alreadyExists:false});assert.equal(calls,1);
});
test('uncertain failure does not expose secret or retry',async()=>{
  let calls=0;const response=await deployment(post(),env,async()=>{calls++;throw Error(env.WEBSITE_DEPLOY_HOOK);});
  assert.equal(response.status,502);assert.equal(calls,1);assert.ok(!(await response.text()).includes('mock-secret'));
});

test('existing pending build is reported without claiming a new deployment',async()=>{
 const id='12345678-1234-1234-1234-123456789abc';
 const response=await deployment(post(),env,async()=>Response.json({success:true,result:{build_uuid:id,already_exists:true,status:'running'}}));
 assert.equal(response.status,202);assert.deepEqual(await response.json(),{buildId:id,alreadyExists:true});
});

// 在真实 workerd 中执行部署模块，使用当前生产兼容日期和模拟外部服务；绝不触发真实 Hook。
test('Workers runtime reads versions and posts only to the fixed hook, rejecting redirects', {timeout:30000}, async t=>{
  const {Miniflare,convertV4MiniflareOptions,Response:LocalResponse}=await import('miniflare');
  const {readFile}=await import('node:fs/promises');
  const {stripTypeScriptTypes}=await import('node:module');
  const source=async path=>stripTypeScriptTypes(await readFile(new URL('../../workers/'+path,import.meta.url),'utf8'));
  const calls=[];let redirect=false;
  const id='12345678-1234-1234-1234-123456789abc';
  const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:'deployment',compatibilityDate:'2026-12-09',compatibilityFlags:['global_fetch_strictly_public'],modules:[
    {type:'ESModule',path:'entry.js',contents:"import {deployment} from './deployment.ts';export default {fetch:(request,env)=>deployment(request,env)};"},
    {type:'ESModule',path:'deployment.ts',contents:await source('deployment.ts')},
    {type:'ESModule',path:'http.ts',contents:await source('http.ts')},
  ],bindings:env,outboundService:async request=>{
    calls.push([request.method,request.url]);
    if(request.url===env.WEBSITE_DEPLOY_HOOK)return redirect?new LocalResponse(null,{status:302,headers:{Location:'https://example.test/never'}}):LocalResponse.json({success:true,result:{build_uuid:id}});
    if(request.url==='https://www.annouimo.com/build-info.json')return LocalResponse.json({website:'1'.repeat(40),writing:'2'.repeat(40),notes:'4'.repeat(40),builtAt:'2026-12-10T00:00:00Z'});
    if(/^https:\/\/api\.github\.com\/repos\/annouimo-web\/(website|writing|notes)\/commits\/main$/.test(request.url))return LocalResponse.json({sha:'3'.repeat(40)});
    return new LocalResponse(null,{status:404});
  }}]}));
  t.after(()=>mf.dispose());
  const status=await mf.dispatchFetch(origin+'/api/deployment/status');
  assert.equal(status.status,200);const data=await status.json();
  assert.equal(data.current.website,'1'.repeat(40));assert.equal(data.current.writing,'2'.repeat(40));
  assert.equal(data.latest.website,'3'.repeat(40));assert.equal(data.latest.writing,'3'.repeat(40));assert.equal(data.latest.notes,'3'.repeat(40));assert.equal(data.current.notes,'4'.repeat(40));assert.equal(data.configured,true);
  const trigger=(requestOrigin=origin)=>mf.dispatchFetch(origin+'/api/deployment/trigger',{method:'POST',headers:{Origin:requestOrigin,'X-Deploy-Request':'1'}});
  assert.equal((await trigger('https://other.example')).status,403);
  const accepted=await trigger();assert.equal(accepted.status,202,await accepted.clone().text());assert.equal((await accepted.json()).buildId,id);
  redirect=true;assert.equal((await trigger()).status,502);
  assert.equal(calls.length,6);assert.equal(calls.filter(([method,url])=>method==='POST'&&url===env.WEBSITE_DEPLOY_HOOK).length,2);
  assert.ok(!calls.some(([,url])=>url==='https://example.test/never'));
});
