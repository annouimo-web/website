import { readDemoWorks } from '../../../../shared/gallery/agents/demo-store.ts';
import { formatProgress } from '../../../../shared/gallery/progress.ts';

// 只在静态预览构建时使用虚构数据；正式接入后由 Gallery 服务端返回已排序摘要。
export function getPreviewWorks() { return readDemoWorks().filter(work=>work.experiences.length)
  .map(work=>{
    const latest=[...work.experiences].sort((a,b)=>b.startedAt.localeCompare(a.startedAt))[0];
    const previous=work.experiences.some(e=>e!==latest && e.completedAt!==null);
    const record=latest.records.at(-1);
    const marker=latest.completedAt!==null ? '' : [
      previous?'✓':'', record && work.progressScale?formatProgress(record.progress,work.progressScale):'◐'
    ].filter(Boolean).join(' ');
    return {id:work.id,title:work.title,type:work.type,marker,completed:latest.completedAt!==null,
      previouslyCompleted:previous,startedAt:latest.startedAt};
  }).sort((a,b)=>b.startedAt.localeCompare(a.startedAt)||(a.id<b.id?-1:1))
  .map(({startedAt,...work})=>work); }

