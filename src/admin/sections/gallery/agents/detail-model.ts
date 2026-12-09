import { parseProgress, type ProgressScale } from './progress.ts';
import type { DemoExperience as DetailExperience, DemoWork as DetailWork } from '../../../../shared/gallery/agents/demo-data.ts';
export type { DemoExperience as DetailExperience, DemoWork as DetailWork } from '../../../../shared/gallery/agents/demo-data.ts';

export function currentProgress(experience: DetailExperience) {
  return experience.records.at(-1)?.progress ?? null;
}

// 开始与再次开始均自动加入首页，不改变过去的经历。
export function startExperience(work: DetailWork, now: string) {
  if (work.experiences.some(e=>e.completedAt===null)) return false;
  work.experiences.push({startedAt:now,completedAt:null,records:[]});
  work.inHome=true;
  return true;
}

// 校验使用所属作品的计量方式；达到总量并不自动完成。
export function recordProgress(experience: DetailExperience, scale: ProgressScale|null, input: string, now: string) {
  if (!scale || experience.completedAt !== null) return false;
  const value = parseProgress(input, scale);
  if (value === null || value === currentProgress(experience)) return false;
  experience.records.push({ progress: value, occurredAt: now });
  return true;
}
