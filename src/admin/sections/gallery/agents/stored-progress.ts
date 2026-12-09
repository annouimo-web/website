import { browserDemoStore, type createDemoStore } from '../../../../shared/gallery/agents/demo-store.ts';
import { currentProgress, recordProgress } from './detail-model.ts';
import type { ProgressRecord } from './progress.ts';

/** 首页记录适配器：保留原格子控件，只把记录与撤销连接到同一份模拟经历。 */
export function storedProgressHistory(id:string, startedAt:string, store:ReturnType<typeof createDemoStore> = browserDemoStore()) {
  function load() {
    const work=store.read().find(work=>work.id===id);
    const experience=work?.experiences.find(e=>e.startedAt===startedAt && e.completedAt===null);
    if(!work || !experience) throw new Error('经历已变化，请刷新页面。');
    return {work,experience};
  }
  let snapshot=load();
  const records:ProgressRecord[]=[];
  return {
    records,
    current:()=>currentProgress(snapshot.experience)??0,
    record(value:number) {
      const previous=snapshot.work;
      const next=structuredClone(previous);
      const experience=next.experiences.find(e=>e.startedAt===startedAt)!;
      // 保证同一次会话内的记录时间可用于准确识别刚新增的快照。
      const last=experience.records.at(-1);
      const now=new Date(Math.max(Date.now(),last?Date.parse(last.occurredAt)+1:0)).toISOString();
      if(!recordProgress(experience,next.progressScale,String(value),now)) return false;
      store.save(next,previous);
      snapshot={work:next,experience};
      records.push(experience.records.at(-1)!);
      return true;
    },
    undo() {
      const last=records.at(-1);
      if(!last) return;
      const previous=snapshot.work;
      const next=structuredClone(previous);
      const experience=next.experiences.find(e=>e.startedAt===startedAt)!;
      const current=experience.records.at(-1);
      if(!current || current.occurredAt!==last.occurredAt || current.progress!==last.progress)
        throw new Error('记录已变化，不能撤销。');
      experience.records.pop();
      store.save(next,previous);
      snapshot={work:next,experience};
      return records.pop();
    },
  };
}
