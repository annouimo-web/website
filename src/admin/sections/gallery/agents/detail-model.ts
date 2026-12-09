import { parseProgress, type ProgressScale } from './progress.ts';
import type { DemoExperience as DetailExperience } from '../../../../shared/gallery/agents/demo-data.ts';
export type { DemoExperience as DetailExperience, DemoWork as DetailWork } from '../../../../shared/gallery/agents/demo-data.ts';

export function currentProgress(experience: DetailExperience) {
  return experience.records.at(-1)?.progress ?? null;
}

// 原型使用和首页相同的数值校验；达到总量并不自动完成。
export function recordProgress(experience: DetailExperience, input: string, now: string) {
  if (!experience.scale || experience.completedAt !== null) return false;
  const value = parseProgress(input, experience.scale);
  if (value === null || value === currentProgress(experience)) return false;
  experience.records.push({ progress: value, occurredAt: now });
  return true;
}

export function parseScale(unit: string, total: string): ProgressScale | null {
  unit = unit.trim();
  total = total.trim();
  if (!unit) {
    if (total) throw new Error('请先填写进度单位');
    return null;
  }
  if (unit === '%') {
    if (total && Number(total) !== 100) throw new Error('百分比总量为 100');
    return { unit, total: 100 };
  }
  if (!total) return { unit, total: null };
  const value = parseProgress(total, { unit, total: null });
  if (value === null || value <= 0) throw new Error('总量必须为正数');
  return { unit, total: value };
}
