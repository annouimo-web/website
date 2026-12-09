import { compare, type Snapshot, type TreeEntry } from '@annouimo-web/reader';
export type ChangeKind = 'A' | 'M' | 'D';
export type ChangeCounts = Record<ChangeKind, number>;
export type NodeMark = ChangeKind | ChangeCounts;

/** 目录显示两版本的路径并集；删除项仍可定位，目录统计按实际文件变化汇总。 */
export function comparisonView(current:Snapshot, baseline?:Snapshot) {
  const changes=baseline?compare(baseline,current):[];
  const entries=new Map(current.entries.map(entry=>[entry.path,entry]));
  const marks=new Map<string,NodeMark>(), counts=new Map<string,ChangeCounts>();
  const totals:ChangeCounts={A:0,M:0,D:0};
  // The union is for navigation only; bytes are still read from their fixed snapshot.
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
  // When a directory was replaced by a file, do not attach old children under a blob.
  const visible=(entry:TreeEntry)=>{
    const parts=entry.path.split('/');
    for(let i=1;i<parts.length;i++)if(entries.get(parts.slice(0,i).join('/'))?.type!=='tree')return false;
    return true;
  };
  return {changes,marks,totals,entries:[...entries.values()].filter(visible)};
}
