import type { WorkReference } from './work-reference';

// 独立编造的演示目录，不使用用户私有书单或真实经历。
export const exampleWorks: WorkReference[] = [
  { id: 'demo-01', title: '系统之美', type: '图书', experiences: [{ completedAt: '2026-01-01' }] },
  { id: 'demo-02', title: '科学革命的结构', type: '图书', experiences: [{ completedAt: null }] },
  { id: 'demo-03', title: '物理世界奇遇记', type: '图书', experiences: [] },
  { id: 'demo-04', title: '月亮与六便士', type: '小说', experiences: [] },
  { id: 'demo-05', title: '海底两万里', type: '小说', experiences: [{ completedAt: '2026-01-01' }, { completedAt: null }] },
  { id: 'demo-06', title: '地球脉动', type: '纪录片', experiences: [] },
  { id: 'demo-07', title: '星际穿越', type: '电影', experiences: [] },
];
