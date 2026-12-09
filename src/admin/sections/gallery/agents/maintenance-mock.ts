// 仅供前端体验：独立虚构数据，不代替 Gallery 的真实校验、签名及事务。
export const kinds = ['workTypes','works','experiences','progressRecords','collections'] as const;
export type Kind = typeof kinds[number];
export type Entity = { id:string; [field:string]:unknown };
export type Delta = { kind:Kind; id:string; before:Entity|null; after:Entity|null };
export type Difference = { entities:Delta[]; home:{before:string[];after:string[]}|null; reinterpretedProgress:{id:string;value:number;oldUnit:string;newUnit:string}[] };
export const scenarios = ['success','conflict','invalid','stale','before-failed','after-failed','unconfirmed','unchanged'] as const;
type Scenario = typeof scenarios[number];
type Data = Record<Kind,Entity[]> & {home:string[]};
export const baseData: Data = {
  workTypes:[{id:'book',name:'图书'},{id:'duplicate-type',name:'旧图书分类'}],
  works:[
    {id:'demo-02',title:'科学革命的结构',typeId:'book',creator:null,releaseYear:1962,progressScale:{unit:'章',total:15}},
    {id:'duplicate',title:'科学革命的结构（重复收录）',typeId:'duplicate-type',creator:null,releaseYear:null,progressScale:null},
    {id:'demo-01',title:'系统之美',typeId:'book',creator:'德内拉·梅多斯',releaseYear:2008,progressScale:{unit:'章',total:15}},
  ],
  experiences:[{id:'demo-exp',workId:'demo-02',startedAt:'2026-12-01T04:00:00.000Z',completed:false,completedAt:null}],
  progressRecords:[{id:'demo-record',experienceId:'demo-exp',occurredAt:'2026-12-03T04:00:00.000Z',progress:5}],
  collections:[{id:'demo-collection',name:'科学哲学',content:'- {{work:demo-02}}\n- {{work:duplicate}}',archived:false}],
  home:['demo-02','demo-01'],
};
const newId='81da75d1-6109-4cd1-a391-67c547f47cf8';
export const sampleCommit='0'.repeat(39)+'1';
const afterCommit='0'.repeat(39)+'2';
export const example = (scenario:Scenario) => {
  const plan:Record<string,unknown> = {
    formatVersion:1,baseCommit:sampleCommit,description:'整理科学哲学相关作品',
    works:{create:[{id:newId,title:'科学发现的逻辑',typeId:'book',creator:'卡尔·波普尔',releaseYear:1934,progressScale:null}],
      update:[{id:'demo-02',creator:'托马斯·库恩'}],delete:['duplicate']},
    workTypes:{delete:['duplicate-type']},
    experiences:{update:[{id:'demo-exp',completed:true,completedAt:null}]},
    progressRecords:{update:[{id:'demo-record',progress:5.5}]},
    collections:{update:[{id:'demo-collection',content:'- **{{work:demo-02}}**\n- {{work:'+newId+'}}\n\n可作为科学哲学入门。'}]},
    home:{workIds:['demo-01','demo-02',newId]},
  };
  if(scenario==='invalid') plan.works={update:[{id:'missing-work',creator:'库恩'}]};
  if(scenario==='unchanged') return {formatVersion:1,baseCommit:sampleCommit,description:'检查数据，无需修改'};
  return plan;
};
const obj=(value:unknown):Record<string,unknown>=>{
  if(!value || typeof value!=='object' || Array.isArray(value)) throw Error('需要 JSON 对象');
  return value as Record<string,unknown>;
};
const arr=(v:unknown):unknown[]=>{if(!Array.isArray(v))throw Error('操作必须是数组');return v;};
const stable=(v:unknown):string=>JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x);
export function previewMock(input:unknown,scenario:Scenario) {
  const plan=obj(input);
  if(plan.formatVersion!==1||plan.baseCommit!==sampleCommit||typeof plan.description!=='string'||!plan.description.trim()) throw Error('模拟预览仅支持示例的 formatVersion、baseCommit 和非空说明；真实校验将在接入 Gallery 后执行。');
  const allowed=['formatVersion','baseCommit','description','home',...kinds];
  if(Object.keys(plan).some(k=>!allowed.includes(k)))throw Error('修改方案包含未知字段');
  if(scenario==='conflict') throw Error('字段冲突：works/demo-02.creator 当前已被修改。');
  const next=structuredClone(baseData);
  const difference:Difference={entities:[],home:null,reinterpretedProgress:[]};
  for(const kind of kinds){
    if(!(kind in plan))continue;
    const operations=obj(plan[kind]);
    if(Object.keys(operations).some(k=>!['create','update','delete'].includes(k))) throw Error(kind+' 包含未知操作');
    const map=new Map(next[kind].map(x=>[x.id,x]));
    const seen=new Set<string>();
    const knownFields=Object.keys(baseData[kind][0]);
    for(const action of ['create','update','delete'] as const){
      if(!(action in operations))continue;
      for(const item of arr(operations[action])){
        const patch=action==='delete'?{id:item}:obj(item);
        const id=patch.id;
        if(typeof id!=='string'||!id||seen.has(id))throw Error(kind+'：ID 无效或重复');
        seen.add(id);
        if(Object.keys(patch).some(k=>!knownFields.includes(k)))throw Error(kind+'：未知字段');
        const before=map.get(id);
        if(action==='create'&&before)throw Error(kind+'/'+id+'：ID 已存在');
        if(action!=='create'&&!before)throw Error(kind+'/'+id+'：对象不存在');
        if(action==='create'&&knownFields.some(k=>!(k in patch)))throw Error(kind+'：新增对象缺少字段');
        const after=action==='delete'?null:{...before,...patch,id};
        if(after)map.set(id,after);else map.delete(id);
        if(stable(before??null)!==stable(after))difference.entities.push({kind,id,before:before??null,after});
      }
    }
    next[kind]=[...map.values()];
  }
  if('home' in plan){
    const ids=arr(obj(plan.home).workIds);
    if(ids.some(x=>typeof x!=='string')||new Set(ids).size!==ids.length)throw Error('首页 ID 无效或重复');
    next.home=ids as string[];
    if(stable(next.home)!==stable(baseData.home))difference.home={before:baseData.home,after:next.home};
  }
  const workIds=new Set(next.works.map(x=>x.id));
  const typeIds=new Set(next.workTypes.map(x=>x.id));
  const expIds=new Set(next.experiences.map(x=>x.id));
  if(next.home.some(id=>!workIds.has(id))||next.experiences.some(x=>!workIds.has(String(x.workId)))||next.works.some(x=>!typeIds.has(String(x.typeId)))||next.progressRecords.some(x=>!expIds.has(String(x.experienceId))))throw Error('候选数据存在无效引用');
  return {description:plan.description,difference,before:baseData,after:next,confirmation:'preview-only'};
}
export type Review = ReturnType<typeof previewMock>;
export async function backupMock(){await delay();return {commit:afterCommit,changed:true};}
const delay=()=>new Promise<void>(resolve=>setTimeout(resolve,350));
export async function confirmMock(review:Review,scenario:Scenario){
  await delay();
  if(!review.difference.entities.length&&!review.difference.home)return {status:'unchanged',message:'没有需要执行的变化。'};
  if(scenario==='stale')return {status:'review-stale',message:'审核后数据已变化，未执行。请重新预览。'};
  if(scenario==='before-failed')return {status:'backup-failed',message:'执行前备份失败，本次未修改数据。'};
  if(scenario==='unconfirmed')return {status:'database-unconfirmed',message:'无法确认数据库是否提交，请先核查当前数据，不要重复执行。'};
  if(scenario==='after-failed')return {status:'applied-backup-failed',message:'模拟修改已完成，但执行后备份失败。只需重试备份，不要重新执行。',before:sampleCommit};
  return {status:'applied',message:'模拟修改已完成，执行前后备份均成功。',before:sampleCommit,after:afterCommit};
}
