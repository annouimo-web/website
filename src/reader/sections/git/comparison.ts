import { compare, type Snapshot, type TreeEntry } from '@annouimo-web/reader';
export type ChangeKind = 'A' | 'M' | 'D';
export type ChangeCounts = Record<ChangeKind, number>;
export type NodeMark = ChangeKind | ChangeCounts;

// 比较时目录同时包含两个版本的路径，因此已删除文件仍能打开查看。
// 增删改统计按实际文件计算，并汇总到上层目录。文件内容仍从各自的固定版本读取。
export function comparisonView(current:Snapshot, baseline?:Snapshot) {
  const changes=baseline?compare(baseline,current):[];
  const entries=new Map(current.entries.map(entry=>[entry.path,entry]));
  const marks=new Map<string,NodeMark>(), counts=new Map<string,ChangeCounts>();
  const totals:ChangeCounts={A:0,M:0,D:0};
  for(const change of changes){
    if(change.before&&!change.after)entries.set(change.path,change.before);
    if((!change.before||change.before.type==='tree')&&(!change.after||change.after.type==='tree'))continue;
    const kind:ChangeKind=({added:'A',modified:'M',deleted:'D'} as const)[change.type];
    marks.set(current.repository+'/'+change.path,kind);totals[kind]++;
    const parts=change.path.split('/');
    for(let i=1;i<parts.length;i++){
      const key=current.repository+'/'+parts.slice(0,i).join('/');
      const count=counts.get(key)??{A:0,M:0,D:0};
      count[kind]++;counts.set(key,count);
    }
  }
  for(const [id,count] of counts)marks.set(id,count);
  // 原目录若已被文件替代，不再将旧子项挂在这个文件下面。
  const visible=(entry:TreeEntry)=>{
    const parts=entry.path.split('/');
    for(let i=1;i<parts.length;i++)if(entries.get(parts.slice(0,i).join('/'))?.type!=='tree')return false;
    return true;
  };
  return {changes,marks,totals,entries:[...entries.values()].filter(visible)};
}
