import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentProgress, parseScale, recordProgress, type DetailExperience } from './detail-model.ts';
test('进度记录允许小数，不重复记录，不自动完成', () => {
  const experience: DetailExperience = { startedAt:'2026-12-01', completedAt:null, scale:{unit:'章',total:15}, records:[] };
  assert.equal(currentProgress(experience), null);
  assert.equal(recordProgress(experience,'7.5','2026-12-08'),true);
  assert.equal(recordProgress(experience,'7.5','2026-12-08'),false);
  assert.equal(recordProgress(experience,'16','2026-12-08'),false);
  assert.equal(recordProgress(experience,'15','2026-12-08'),true);
  assert.equal(experience.completedAt,null);
  experience.completedAt = '2026-12-09';
  assert.equal(recordProgress(experience,'12','2026-12-09'),false);
});
test('开始允许不记进度、未知总量与百分比', () => {
  assert.equal(parseScale('',''),null);
  assert.deepEqual(parseScale('章',''),{unit:'章',total:null});
  assert.deepEqual(parseScale('%',''),{unit:'%',total:100});
  assert.throws(()=>parseScale('','15'));
  assert.throws(()=>parseScale('章','0'));
  assert.throws(()=>parseScale('%','20'));
});
