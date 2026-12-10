import assert from 'node:assert/strict';
import {test} from 'node:test';
import {deployment} from '../../workers/deployment.ts';
const origin='https://admin.annouimo.com',env={ADMIN_ORIGIN:origin,WEBSITE_DEPLOY_HOOK:'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/mock-secret'};
const req=(path,method='GET',headers={})=>new Request(origin+'/api/deployment/'+path,{method,headers});
const post=()=>req('trigger','POST',{Origin:origin,'X-Deploy-Request':'1'});
test('GET reports independent deployed and source versions without disclosing hook',async()=>{
  const result=await deployment(req('status'),env,async url=>Response.json(String(url).includes('build-info')?{website:'1'.repeat(40),writing:'2'.repeat(40),builtAt:'2026-12-10T00:00:00Z'}:{sha:'3'.repeat(40)}));
  const body=await result.json();
  assert.equal(body.current.writing,'2'.repeat(40));assert.equal(body.latest.website,'3'.repeat(40));assert.equal(body.configured,true);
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
    calls++;assert.equal(url,env.WEBSITE_DEPLOY_HOOK);assert.equal(init.method,'POST');assert.equal(init.redirect,'error');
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
