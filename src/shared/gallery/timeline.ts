// 同 Gallery domain/timeline.ts 的展示时间：开始日期、首次进度、完成日期，依次补足未知事实。
export type TimelineExperience={startedAt?:string|null;completedAt:string|null;records?:readonly {occurredAt:string|null}[]};
export function timelineDate(e:TimelineExperience):number|null{
  const date=(v?:string|null)=>{const t=Date.parse(v??'');return Number.isFinite(t)?t:null;};
  let earliest:number|null=null;
  for(const record of e.records??[]){const t=date(record.occurredAt);if(t!==null)earliest=earliest===null?t:Math.min(earliest,t);}
  return date(e.startedAt)??earliest??date(e.completedAt);
}
export function newestFirst(a:number|null,b:number|null){return a===b?0:a===null?1:b===null?-1:b-a;}
export function latestExperienceDate(experiences:readonly TimelineExperience[]){
  let latest:number|null=null;
  for(const e of experiences){const t=timelineDate(e);if(t!==null)latest=latest===null?t:Math.max(latest,t);}
  return latest;
}
