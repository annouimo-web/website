import type { ProgressScale } from '../../../../shared/gallery/progress';

interface MockWork {
  title: string;
  scale: ProgressScale;
  progress: number;
}

const work = (title: string, unit: string, total: number | null, progress: number): MockWork =>
  ({ title, scale: { unit, total }, progress });

const book = work('示例图书', '章', 15, 7);
const series = work('示例电视剧', '集', 26, 12);

export const scenarios = [
  { id: 'single', name: '单部图书 · 15 章', works: [book] },
  { id: 'multiple', name: '图书与电视剧', works: [book, series] },
  { id: 'long', name: '教材 · 120 节', works: [work('示例教材', '节', 120, 47)] },
  { id: 'percent', name: '电子书 · 百分比', works: [work('示例电子书', '%', 100, 47)] },
  { id: 'fraction', name: '非整数 · 7.5 章', works: [work('示例图书', '章', 15, 7.5)] },
  { id: 'unknown', name: '未知总量', works: [work('示例长篇作品', '章', null, 38)] },
];
