import { exampleWorks } from './example-collection';
import { scenarios } from './mock';
import type { DetailWork, DetailExperience } from './detail-model';

const experience = (startedAt: string, completedAt: string | null, unit: string, total: number | null, values: [string, number][]): DetailExperience =>
  ({ startedAt, completedAt, scale: { unit, total }, records: values.map(([occurredAt, progress]) => ({ occurredAt, progress })) });

// 与清单引用使用相同作品 ID；模拟记录与任何真实个人数据无关。
const examples: DetailWork[] = exampleWorks.map(work => ({
  id: work.id, title: work.title, type: work.type, creator: null, year: null,
  inHome: false,
  experiences: work.experiences.map((entry, i) => experience(
    i ? '2026-12-01' : '2026-01-01', entry.completedAt, '章', 15,
    entry.completedAt ? [] : [['2026-12-01', 2], ['2026-12-06', 5.5], ['2026-12-08', 7]],
  )),
}));
const reading = examples.find(work => work.id === 'demo-02')!;
reading.creator = '托马斯·库恩';
reading.year = 1962;
reading.inHome = true;
reading.experiences[0].startedAt = '2026-12-01';
examples.find(work => work.id === 'demo-01')!.experiences = [
  experience('2025-12-12', '2026-01-01', '章', 15, [['2025-12-20', 8], ['2026-01-01', 15]]),
];
const reread = examples.find(work => work.id === 'demo-05')!;
reread.experiences[0] = experience('2025-12-10', '2026-01-01', '章', 15, [['2026-01-01', 15]]);
reread.inHome = true;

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
