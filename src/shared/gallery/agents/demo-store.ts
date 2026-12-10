import { demoWorks, type DemoWork } from './demo-data.ts';
import type { Collection } from './api.ts';

// 仅用于静态预览；公开与管理页面同源，使用同一份本地模拟状态。
// 作品级计量与旧模拟结构不兼容；新预览从虚构初始数据开始，不迁移浏览器测试记录。
export const DEMO_KEY = 'annouimo-gallery-preview-v2';
const COLLECTIONS_KEY=DEMO_KEY+'-collections';
const initialCollections:Collection[]=[{id:'demo-collection',name:'阅读清单示例',archived:false,content:"## 科学与思维\n\n1. **{{work:demo-01}}**\n2. {{work:demo-02}}\n3. {{work:demo-03}}：可作为补充阅读。\n\n## 文学与影视\n\n### 文学\n\n1. **{{work:demo-04}}**\n2. {{work:demo-05}}\n\n### 影视\n\n1. {{work:demo-06}}\n2. {{work:demo-07}}\n\n也可以将 {{work:demo-02}} 与 {{work:demo-03}} 放在同一段文字中比较。\n"}];
export interface DemoStorage { getItem(key:string):string|null; setItem(key:string,value:string):void; removeItem(key:string):void; }
export function createDemoStore(storage: DemoStorage) {
  function read(): DemoWork[] {
    const raw=storage.getItem(DEMO_KEY);
    if(raw===null)return structuredClone(demoWorks);
    const stored=JSON.parse(raw) as DemoWork[],ids=new Set(stored.map(w=>w.id));
    return [...stored,...structuredClone(demoWorks.filter(w=>w.id.startsWith('demo-stress-')&&!ids.has(w.id)))];
  }
  function save(next: DemoWork, previous: DemoWork) {
    const works=read();
    const index=works.findIndex(work=>work.id===next.id);
    if(index<0 || JSON.stringify(works[index])!==JSON.stringify(previous))
      throw new Error('模拟数据已变化，请刷新页面后重试。');
    // 新加入首页的作品放在末尾；不会因完成而自动移除。
    if(!previous.inHome && next.inHome) { works.splice(index,1); works.push(next); }
    else works[index]=next;
    storage.setItem(DEMO_KEY,JSON.stringify(works));
  }
  function collections():Collection[]{
    const raw=storage.getItem(COLLECTIONS_KEY);
    return raw===null?structuredClone(initialCollections):JSON.parse(raw);
  }
  function saveCollection(value:Omit<Collection,'id'> & {id?:string}){
    const all=collections(),id=value.id??crypto.randomUUID();
    const next={...value,id};
    const index=all.findIndex(c=>c.id===id);
    if(value.id&&index<0)throw Error('清单不存在');
    if(index<0)all.push(next);else all[index]=next;
    storage.setItem(COLLECTIONS_KEY,JSON.stringify(all));return next;
  }
  return {read,save,collections,saveCollection,reset:()=>{storage.removeItem(DEMO_KEY);storage.removeItem(COLLECTIONS_KEY);}};
}
export function browserDemoStore() { return createDemoStore(window.localStorage); }
/** SSR 只读初始虚构数据；浏览器读取同一份本地记录。 */
export function readDemoWorks(): DemoWork[] {
  return typeof window==='undefined' ? structuredClone(demoWorks) : browserDemoStore().read();
}
export function saveDemoWork(next:DemoWork, previous:DemoWork) { browserDemoStore().save(next,previous); }
