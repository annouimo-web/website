import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterWorks, experienceKind, type LibraryWork } from './library-model.ts';
const works: LibraryWork[] = [
  {id:'a',title:'系统之美',creator:'梅多斯',year:2008,type:'图书',experiences:[{completedAt:'2026-01-01'},{completedAt:null}]},
  {id:'b',title:'科学革命的结构',creator:'库恩',year:1962,type:'图书',experiences:[{completedAt:null}]},
  {id:'c',title:'地球脉动',creator:'BBC',year:2006,type:'纪录片',experiences:[]},
];
const all = {query:'',type:'',experience:''};
test('搜索标题及创作者，支持大小写和首尾空格',()=>{
  assert.equal(filterWorks(works,{...all,query:'  bbc '})[0]?.id,'c');
  assert.equal(filterWorks(works,{...all,query:'革命'})[0]?.id,'b');
  assert.equal(filterWorks(works,{...all,query:'不存在'}).length,0);
});
test('类型和经历组合筛选，完成事实优先于再次开始',()=>{
  assert.equal(experienceKind(works[0]),'done');
  assert.equal(experienceKind(works[1]),'active');
  assert.equal(experienceKind(works[2]),'new');
  assert.deepEqual(filterWorks(works,{...all,type:'图书',experience:'done'}).map(w=>w.id),['a']);
  assert.equal(filterWorks(works,{...all,type:'纪录片',experience:'active'}).length,0);
});
test('名称排序不改变原始数据',()=>{
  const result = filterWorks(works,{...all,sort:'name'});
  assert.deepEqual(result.map(w=>w.title),works.map(w=>w.title).sort((a,b)=>a.localeCompare(b,'zh-CN')));
  assert.deepEqual(works.map(w=>w.id),['a','b','c']);
});

test('最近经历默认排序，未知时间与未接触置后；年份缺失置后',()=>{
 const rows:LibraryWork[]=[...works,{id:'d',title:'新书',creator:null,year:null,type:'图书',experiences:[{startedAt:'2026-12-10',completedAt:null}]},{id:'e',title:'补足时间',creator:null,year:2024,type:'图书',experiences:[{startedAt:null,completedAt:null,records:[{occurredAt:'2026-12-01'}]}]}];
 assert.deepEqual(filterWorks(rows,all).map(w=>w.id).slice(0,2),['d','e']);
 assert.equal(filterWorks(rows,all).at(-1)?.id,'c');
 assert.equal(filterWorks(rows,{...all,sort:'year'}).at(-1)?.id,'d');
});
