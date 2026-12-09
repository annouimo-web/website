import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mockDetail, mockHome, mockLibrary } from './detail-mock.ts';
test('日常首页、清单和作品库共用模拟作品；控件边界测试不混入收藏',()=>{
  const library=mockLibrary();
  assert.ok(mockHome().length>0);
  for(const work of mockHome()){
    assert.ok(library.some(item=>item.id===work.id));
    assert.equal(mockDetail(work.id)?.title,work.title);
  }
  assert.equal(library.some(work=>work.id.startsWith('home-')),false);
  assert.equal(mockDetail('home-single-0'),undefined);
});
