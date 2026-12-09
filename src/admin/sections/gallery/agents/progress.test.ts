import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProgressHistory, parseProgress, gridWindow, formatProgress, windowAfterRecord } from './progress.ts';

test('一次位置跳转只产生一条记录，重复值不写入，撤销删除记录', () => {
  const h = createProgressHistory(7, { unit: '章', total: 15 });
  assert.equal(h.record(10), true);
  assert.equal(h.records.length, 1);
  assert.equal(h.record(10), false);
  assert.equal(h.record(7.3), true);
  assert.equal(h.current(), 7.3);
  h.undo();
  assert.equal(h.current(), 10);
  assert.equal(h.records.length, 1);
  h.undo();
  assert.equal(h.current(), 7);
});

test('数值校验支持小数、0、未知总量，拒绝越界和无效输入', () => {
  const scale = { unit: '%', total: 100 };
  assert.equal(parseProgress('47.2', scale), 47.2);
  assert.equal(parseProgress('0', scale), 0);
  for (const text of ['', '100.1', '-1', 'NaN', 'Infinity', '1e2', '0x10']) assert.equal(parseProgress(text, scale), null);
  assert.equal(parseProgress('200.3', { unit: '章', total: null }), 200.3);
  assert.equal(formatProgress(47.2, scale), '47.2%');
});

test('格子按空间切换完整或局部窗口，边界不越界', () => {
  assert.deepEqual(gridWindow(7, 15, 20).positions, Array.from({length:15}, (_,i)=>i+1));
  const window = gridWindow(47, 100, 9);
  assert.equal(window.positions.length, 9);
  assert.ok(window.positions.includes(47));
  assert.equal(gridWindow(100, 100, 9).positions.at(-1), 100);
  assert.equal(gridWindow(1, 100, 9, -8).start, 1);
  assert.ok(gridWindow(38, null, 9).positions.includes(38));
  assert.deepEqual(gridWindow(.5, .5, 9).positions, []);
});

test('日常记录保持原窗口，靠近边缘才移位', () => {
  assert.equal(windowAfterRecord(48, 100, 9, 44), 44);
  assert.equal(windowAfterRecord(7, 15, 20, 1), 1);
  assert.equal(windowAfterRecord(51, 100, 9, 44), 48);
  assert.equal(windowAfterRecord(100, 100, 9, 44), 92);
  assert.equal(windowAfterRecord(97, 100, 9, 92), 92);
  assert.equal(windowAfterRecord(40, null, 9, 36), 36);
});
