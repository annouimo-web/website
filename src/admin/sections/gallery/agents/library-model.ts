import { experienceMark, type WorkReference } from './work-reference.ts';

import { latestExperienceDate, newestFirst, type TimelineExperience } from '../../../../shared/gallery/timeline.ts';

export interface LibraryWork extends WorkReference {
  experiences: (WorkReference['experiences'][number] & TimelineExperience)[];
  creator: string | null;
  year: number | null;
}
export interface LibraryFilter {
  query: string;
  type: string;
  experience: string;
  sort?: string;
}

// 与清单复用同一事实推导：曾经完成优先，不额外存储状态。
export function experienceKind(work: LibraryWork) {
  const mark = experienceMark(work);
  return mark?.symbol === '✓' ? 'done' : mark ? 'active' : 'new';
}

export function filterWorks(works: readonly LibraryWork[], filter: LibraryFilter) {
  const query = filter.query.trim().toLocaleLowerCase();
  return works.filter(work =>
    (!filter.type || (work.typeId ?? work.type) === filter.type) &&
    (!filter.experience || experienceKind(work) === filter.experience) &&
    (!query || [work.title, work.creator ?? ''].some(value => value.toLocaleLowerCase().includes(query)))
  ).sort((a,b) => {
    const name=()=>a.title.localeCompare(b.title,'zh-CN',{numeric:true})||a.id.localeCompare(b.id);
    if(filter.sort==='name')return name();
    if(filter.sort==='year')return newestFirst(a.year,b.year)||name();
    return Number(!a.experiences.length)-Number(!b.experiences.length)||
      newestFirst(latestExperienceDate(a.experiences),latestExperienceDate(b.experiences))||name();
  });
}
