export function designNavigation(base:string, progress=false) {
  return {
    breadcrumb:[{name:'工程预览',href:base+'/'},{name:'设计预览',href:base+'/design/'}],
    navigation:[{name:'进度控件',href:base+'/design/gallery-progress/',current:progress?'page' as const:undefined}],
  };
}
