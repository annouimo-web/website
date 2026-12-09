import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStore, type DemoStorage } from '../../../../shared/gallery/agents/demo-store.ts';
import { storedProgressHistory } from './stored-progress.ts';
import { currentProgress, recordProgress } from './detail-model.ts';
function memoryStorage(): DemoStorage {
  const map=new Map<string,string>();
  return {getItem:key=>map.get(key)??null,setItem:(key,value)=>{map.set(key,value)},removeItem:key=>{map.delete(key)}};
}
test('跨页面读取同一状态；开始、进度、完成与首页独立',()=>{
  const storage=memoryStorage(), store=createDemoStore(storage);
  const previous=store.read().find(w=>w.id==='demo-03')!;
  const next=structuredClone(previous);
  next.inHome=true;
  next.experiences.push({startedAt:'2026-12-09T10:00:00Z',completedAt:null,scale:{unit:'章',total:10},records:[]});
  store.save(next,previous);
  const other=createDemoStore(storage);
  const before=other.read().at(-1)!;
  assert.equal(before.id,next.id);
  const after=structuredClone(before);
  assert.equal(recordProgress(after.experiences[0],'10','2026-12-09T11:00:00Z'),true);
  other.save(after,before);
  assert.equal(currentProgress(store.read().at(-1)!.experiences[0]),10);
  assert.equal(store.read().at(-1)!.experiences[0].completedAt,null);
  assert.throws(()=>store.save(next,previous),/已变化/);
  const done=structuredClone(after); done.experiences[0].completedAt='2026-12-09T12:00:00Z';
  store.save(done,after);
  assert.equal(other.read().at(-1)!.inHome,true);
  store.reset();
  assert.equal(other.read().find(w=>w.id===next.id)!.experiences.length,0);
});

test('首页格子写入详情历史，撤销仅删除本次记录，拒绝覆盖并发变化',()=>{
  const store=createDemoStore(memoryStorage());
  const id='demo-02', start=store.read().find(w=>w.id===id)!.experiences[0].startedAt;
  const history=storedProgressHistory(id,start,store);
  assert.equal(history.current(),7);
  assert.equal(history.record(8.5),true);
  assert.equal(store.read().find(w=>w.id===id)!.experiences[0].records.at(-1)!.progress,8.5);
  assert.equal(history.undo()!.progress,8.5);
  assert.equal(history.current(),7);
  assert.equal(history.record(9),true);
  const previous=store.read().find(w=>w.id===id)!;
  const next=structuredClone(previous);
  next.experiences[0].completedAt='2026-12-10T12:00:00Z';
  store.save(next,previous);
  assert.throws(()=>history.undo(),/已变化/);
});
