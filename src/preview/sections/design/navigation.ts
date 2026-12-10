const pages = [
  { id:'index', name:'公共设计', description:'排版、控件与组件', path:'/design/' },
  { id:'gallery-progress', name:'陈列室', description:'进度交互设计', path:'/design/gallery-progress/' },
  { id:'reader-git', name:'Reader', description:'Git 与版本比较', path:'/design/reader-git/' },
] as const;

export function designEntries(base:string) {
  return pages.map(({name,description,path})=>({name,description,href:base+path}));
}

export function designNavigation(base:string,current:typeof pages[number]['id']='index') {
  return {
    breadcrumb:[{name:'工程预览',href:base+'/'},{name:'设计预览',href:base+'/design/'}],
    navigation:pages.map(({id,name,path})=>({name,href:base+path,current:id===current?'page' as const:undefined})),
  };
}
