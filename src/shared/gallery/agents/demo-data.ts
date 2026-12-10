import type { ProgressScale } from '../progress.ts';

// 仅用于预览的虚构经历，不读取任何真实私人数据。
export interface DemoExperience {
  startedAt: string;
  completedAt: string | null;
  records: {occurredAt:string;progress:number}[];
}
export interface DemoWork {
  id:string; title:string; type:string; creator:string|null; year:number|null;
  progressScale:ProgressScale|null;
  inHome:boolean; experiences:DemoExperience[];
}
// 独立编造的演示目录，不使用用户私有书单或真实经历。
const exampleWorks = [
  { id: 'demo-01', title: '系统之美', type: '图书', experiences: [{ completedAt: '2026-01-01' }] },
  { id: 'demo-02', title: '科学革命的结构', type: '图书', experiences: [{ completedAt: null }] },
  { id: 'demo-03', title: '物理世界奇遇记', type: '图书', experiences: [] },
  { id: 'demo-04', title: '月亮与六便士', type: '小说', experiences: [] },
  { id: 'demo-05', title: '海底两万里', type: '小说', experiences: [{ completedAt: '2026-01-01' }, { completedAt: null }] },
  { id: 'demo-06', title: '地球脉动', type: '纪录片', experiences: [] },
  { id: 'demo-07', title: '星际穿越', type: '电影', experiences: [] },
];


const experience = (startedAt: string, completedAt: string | null, values: [string, number][]): DemoExperience =>
  ({ startedAt, completedAt, records: values.map(([occurredAt, progress]) => ({ occurredAt, progress })) });

// 与清单引用使用相同作品 ID；模拟记录与任何真实个人数据无关。
export const demoWorks: DemoWork[] = exampleWorks.map(work => ({
  id: work.id, title: work.title, type: work.type, creator: null, year: null,
  progressScale: {unit:'章',total:work.id==='demo-03'?12:15},
  inHome: false,
  experiences: work.experiences.map((entry, i) => experience(
    i ? '2026-12-01' : '2026-01-01', entry.completedAt,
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
for (const work of demoWorks) {
  if (metadata[work.id]) [work.creator, work.year] = metadata[work.id];
}

const reading = demoWorks.find(work => work.id === 'demo-02')!;
reading.inHome = true;
reading.experiences[0].startedAt = '2026-12-01';
demoWorks.find(work => work.id === 'demo-01')!.experiences = [
  experience('2025-12-12', '2026-01-01', [['2025-12-20', 8], ['2026-01-01', 15]]),
];
const reread = demoWorks.find(work => work.id === 'demo-05')!;
reread.experiences[0] = experience('2025-12-10', '2026-01-01', [['2026-01-01', 15]]);
reread.inHome = true;


// 额外作品用于检验公开目录的密度，同样为虚构经历，管理端同步可见。
const more: [string,string,string][] = [
  ['时间简史','图书','2026-11-21'],['宇宙的结构','图书','2026-10-23'],
  ['沙丘','小说','2026-09-18'],['楚门的世界','电影','2026-09-03'],
  ['万历十五年','图书','2026-08-20'],['美丽新世界','小说','2026-07-03'],
  ['哥德尔、艾舍尔、巴赫','图书','2026-06-18'],['人类简史','图书','2026-06-02'],
  ['乡土中国','图书','2026-05-20'],['银河帝国','小说','2026-04-11'],
  ['2001 太空漫游','电影','2026-03-20'],['有限与无限的游戏','图书','2026-02-02'],
];
for (const [i,[title,type,startedAt]] of more.entries()) {
  demoWorks.push({id:'demo-extra-'+i,title,type,creator:null,year:null,inHome:false,progressScale:null,
    experiences:[{startedAt,completedAt:i===6?null:startedAt,records:[]}]});
}
const documentary=demoWorks.find(work=>work.id==='demo-06')!;
documentary.progressScale={unit:'集',total:11};
documentary.experiences=[experience('2026-11-27',null,[['2026-12-05',4]])];
const movie=demoWorks.find(work=>work.id==='demo-07')!;
movie.progressScale=null;
movie.experiences=[{startedAt:'2026-01-15',completedAt:'2026-01-15',records:[]}];

// 大目录仅用虚构名称测试横向网格、分类截断和长标题。
for(const [type,total] of [['动画',160],['图书',65],['教材',25]] as const){
  for(let i=0;i<total;i++){
    const date=new Date(Date.UTC(2024,0,1+i)).toISOString().slice(0,10);
    demoWorks.push({id:'demo-stress-'+type+'-'+i,title:'示例'+type+' '+(i+1)+(i%7===0?'：用于验证长标题在目录中的自然换行与阅读顺序':''),type,creator:null,year:null,progressScale:null,inHome:false,experiences:[experience(date,date,[])]});
  }
}
