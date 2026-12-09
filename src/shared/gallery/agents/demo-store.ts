import { demoWorks, type DemoWork } from './demo-data.ts';

// 仅用于静态预览；公开与管理页面同源，使用同一份本地模拟状态。
// 作品级计量与旧模拟结构不兼容；新预览从虚构初始数据开始，不迁移浏览器测试记录。
export const DEMO_KEY = 'annouimo-gallery-preview-v2';
export interface DemoStorage { getItem(key:string):string|null; setItem(key:string,value:string):void; removeItem(key:string):void; }
export function createDemoStore(storage: DemoStorage) {
  function read(): DemoWork[] {
    const raw=storage.getItem(DEMO_KEY);
    return raw===null ? structuredClone(demoWorks) : JSON.parse(raw) as DemoWork[];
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
  return {read,save,reset:()=>storage.removeItem(DEMO_KEY)};
}
export function browserDemoStore() { return createDemoStore(window.localStorage); }
/** SSR 只读初始虚构数据；浏览器读取同一份本地记录。 */
export function readDemoWorks(): DemoWork[] {
  return typeof window==='undefined' ? structuredClone(demoWorks) : browserDemoStore().read();
}
export function saveDemoWork(next:DemoWork, previous:DemoWork) { browserDemoStore().save(next,previous); }
