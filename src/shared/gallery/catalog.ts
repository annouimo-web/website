import type {Catalog} from './agents/api.ts';
export const CATEGORY_LIMIT=12;
export function groupCatalog(catalog:Catalog){
  const names=new Map(catalog.types.map(t=>[t.id,t.name]));
  const groups=new Map<string,{id:string;name:string;works:Catalog['works']}>();
  // 后端顺序就是经历时间倒序，不增加公开时间字段。
  for(const work of catalog.works){
    if(!groups.has(work.typeId))groups.set(work.typeId,{id:work.typeId,name:names.get(work.typeId)??work.typeId,works:[]});
    groups.get(work.typeId)!.works.push(work);
  }
  return [...groups.values()];
}
