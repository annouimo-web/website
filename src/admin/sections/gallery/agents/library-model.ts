import { experienceMark, type WorkReference } from './work-reference.ts';

export interface LibraryWork extends WorkReference {
  creator: string | null;
  year: number | null;
}
export interface LibraryFilter {
  query: string;
  type: string;
  experience: string;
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
  ).sort((a,b) => a.title.localeCompare(b.title,'zh-CN') || a.id.localeCompare(b.id));
}
