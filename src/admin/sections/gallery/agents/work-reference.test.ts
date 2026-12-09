import { test } from 'node:test';
import assert from 'node:assert/strict';
import { experienceMark, type WorkReference } from './work-reference.ts';

test('经历标记只由已发生的事实推导', () => {
  const work: WorkReference = { id:'test', title:'示例', type:'图书', experiences:[] };
  assert.equal(experienceMark(work), null);
  work.experiences.push({completedAt:null});
  assert.equal(experienceMark(work)?.label, '有经历，但未曾完成');
  work.experiences.push({completedAt:'2026-01-01'});
  assert.equal(experienceMark(work)?.label, '曾经完成');
});
