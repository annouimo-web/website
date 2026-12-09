// 陈列室只定义业务位置；顶栏、响应式行为和选中样式由公共 Page 负责。
type Section = 'home' | 'library' | 'collections' | 'maintenance';
type ObjectCrumb = { name: string; id?: string };
export function galleryNavigation(base: string, active?: Section, object?: ObjectCrumb) {
  const root = base + '/gallery/';
  const entries: {key:Section;name:string;href:string}[] = [
    {key:'library',name:'作品库',href:root+'library/'},
    {key:'collections',name:'清单',href:root+'collections/'},
    {key:'maintenance',name:'维护',href:root+'maintenance/'},
  ];
  return {
    breadcrumb: [
      {name:'管理端',href:base+'/'},
      {name:'陈列室',href:root},
      ...(object ? [{...object,collapse:true}] : []),
    ],
    navigation: entries.map(({key,...item})=>({
      ...item,
      current: key === active ? (object ? 'location' as const : 'page' as const) : undefined,
    })),
  };
}
