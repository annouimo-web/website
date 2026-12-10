import { readDemoWorks } from '../../../../shared/gallery/agents/demo-store.ts';
import { timelineDate, newestFirst } from '../../../../shared/gallery/timeline.ts';
import type {Catalog} from '../../../../shared/gallery/agents/api.ts';

export function getPreviewCatalog():Catalog{
  const works=readDemoWorks().filter(work=>work.experiences.length);
  const counts=new Map<string,number>();
  for(const work of works)counts.set(work.title,(counts.get(work.title)??0)+1);
  const summaries=works.map(work=>{
    const latest=[...work.experiences].sort((a,b)=>newestFirst(timelineDate(a),timelineDate(b))||a.startedAt.localeCompare(b.startedAt))[0];
    const completed=latest.completedAt!==null;
    const record=[...latest.records].sort((a,b)=>newestFirst(Date.parse(a.occurredAt),Date.parse(b.occurredAt)))[0];
    return {date:timelineDate(latest),summary:{id:work.id,title:work.title,typeId:work.type,
      ...(counts.get(work.title)!>1?{creator:work.creator,releaseYear:work.year}:{}),
      completed,previouslyCompleted:work.experiences.some(e=>e!==latest&&e.completedAt!==null),
      progress:!completed&&record&&work.progressScale?{value:record.progress,scale:work.progressScale}:null}};
  }).sort((a,b)=>newestFirst(a.date,b.date)||(a.summary.id<b.summary.id?-1:1));
  return {types:[...new Set(works.map(w=>w.type))].map(name=>({id:name,name})),works:summaries.map(w=>w.summary)};
}
