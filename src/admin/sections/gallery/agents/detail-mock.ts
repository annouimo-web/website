import type { WorkReference } from './work-reference.ts';
import { scenarios } from './mock.ts';
import type { DetailWork, DetailExperience } from './detail-model.ts';

// 独立编造的演示目录，不使用用户私有书单或真实经历。
const exampleWorks: WorkReference[] = [
  { id: 'demo-01', title: '系统之美', type: '图书', experiences: [{ completedAt: '2026-01-01' }] },
  { id: 'demo-02', title: '科学革命的结构', type: '图书', experiences: [{ completedAt: null }] },
  { id: 'demo-03', title: '物理世界奇遇记', type: '图书', experiences: [] },
  { id: 'demo-04', title: '月亮与六便士', type: '小说', experiences: [] },
  { id: 'demo-05', title: '海底两万里', type: '小说', experiences: [{ completedAt: '2026-01-01' }, { completedAt: null }] },
  { id: 'demo-06', title: '地球脉动', type: '纪录片', experiences: [] },
  { id: 'demo-07', title: '星际穿越', type: '电影', experiences: [] },
];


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
// 模拟作品元数据统一供详情与作品库使用；缺失项仍允许留空。
const metadata: Record<string, [string, number]> = {
  'demo-01': ['德内拉·梅多斯', 2008],
  'demo-02': ['托马斯·库恩', 1962],
  'demo-04': ['毛姆', 1919],
  'demo-05': ['儒勒·凡尔纳', 1870],
  'demo-06': ['BBC', 2006],
  'demo-07': ['克里斯托弗·诺兰', 2014],
};
for (const work of examples) {
  if (metadata[work.id]) [work.creator, work.year] = metadata[work.id];
}

const reading = examples.find(work => work.id === 'demo-02')!;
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
