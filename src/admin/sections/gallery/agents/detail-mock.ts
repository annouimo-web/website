import { demoWorks as examples } from '../../../../shared/gallery/agents/demo-data.ts';
import { scenarios } from './mock.ts';
import type { DetailWork, DetailExperience } from './detail-model.ts';

const experience = (startedAt: string, completedAt: string | null, unit: string, total: number | null, values: [string, number][]): DetailExperience =>
  ({ startedAt, completedAt, scale: { unit, total }, records: values.map(([occurredAt, progress]) => ({ occurredAt, progress })) });

const homeExamples: DetailWork[] = scenarios.flatMap(scene => scene.works.map((work, i) => ({
  id: 'home-' + scene.id + '-' + i,
  title: work.title, type: '示例作品', creator: null, year: null, inHome: true,
  experiences: [experience('2026-12-01', null, work.scale.unit, work.scale.total,
    [['2026-12-08', work.progress]])],
})));

export function mockDetail(id: string) {
  const work = [...examples, ...homeExamples].find(work => work.id === id);
  return work ? structuredClone(work) : undefined;
}

// 首页的格子边界测试场景不是独立收藏，不将重复的测试作品混入作品库。
export function mockLibrary() {
  return examples.map(({id,title,type,creator,year,experiences}) => ({
    id,title,type,creator,year,experiences: experiences.map(({completedAt}) => ({completedAt})),
  }));
}

/** 日常场景与清单、作品库和详情使用相同的作品；边界测试场景单独保留。 */
export function mockHome() {
  return examples.filter(work=>work.inHome).flatMap(work=>{
    const entry=work.experiences.findLast(experience=>experience.completedAt===null);
    return entry?.scale ? [{id:work.id,title:work.title,scale:entry.scale,progress:entry.records.at(-1)?.progress ?? 0}] : [];
  });
}
