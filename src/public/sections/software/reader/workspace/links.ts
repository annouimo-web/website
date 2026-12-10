export type ReadingTarget = {repo:string;branch?:string;commit?:string;path?:string;anchor?:string};

// 手动打开接受仓库主页地址；阅读链接中的 repo 只使用 owner/repository。
export function repositoryName(value:string,allowUrl=false) {
  const input=value.trim();
  const name=allowUrl?input.replace(/^https?:\/\/github\.com\//i,'').replace(/\/$/,''):input;
  if(!/^[\w-]+\/[\w.-]+$/.test(name)||/\/\.{1,2}$/.test(name))throw new Error('请输入 GitHub 仓库地址或 owner/repository。');
  return name.toLowerCase();
}

export function ownerName(value:string){
  const name=value.trim().replace(/^https?:\/\/github\.com\//i,'').replace(/\/$/,'');
  if(!/^[\w-]+$/.test(name))throw new Error('请输入 GitHub 组织或账户的登录名。');
  return name.toLowerCase();
}

// 链接只决定首次打开的内容，不改变地址栏。
export function readingTarget(search:string):ReadingTarget|{owner:string}|undefined {
  const query=new URLSearchParams(search);
  const keys=['owner','repo','branch','commit','path'];
  if(!keys.some(key=>query.has(key)))return;
  for(const key of keys)if(query.getAll(key).length>1)throw new Error('链接参数重复：'+key);
  // 组织入口与指定仓库的阅读链接互斥，不修改关注设置。
  if(query.has('owner')){
    const owner=query.get('owner')??'';
    if(!/^[\w-]+$/.test(owner)||keys.slice(1).some(key=>query.has(key)))throw new Error('请输入有效的 GitHub 所有者，不能同时指定仓库或版本。');
    return {owner:owner.toLowerCase()};
  }
  const repo=repositoryName(query.get('repo')??'');
  const branch=query.get('branch')??undefined,commit=query.get('commit')??undefined,path=query.get('path')??undefined;
  if(branch!==undefined&&!branch)throw new Error('链接中的分支不能为空。');
  if(commit!==undefined&&!/^[0-9a-f]{40}$/i.test(commit))throw new Error('链接需要完整的提交 SHA。');
  return {repo,branch,commit:commit?.toLowerCase(),path};
}

export function readingLink(target:ReadingTarget) {
  const url=new URL(location.href);
  url.search='';url.hash='';
  url.searchParams.set('repo',target.repo);
  if(target.branch)url.searchParams.set('branch',target.branch);
  if(target.commit)url.searchParams.set('commit',target.commit);
  if(target.path)url.searchParams.set('path',target.path);
  return url.href;
}

/** 只识别仓库主页与 blob/tree 路径。其他 GitHub 页面保持原链接。 */
export function githubReadingTarget(href:string){
  try{
    const url=new URL(href);
    if(url.origin!=='https://github.com'||url.username||url.password||url.search)return;
    const parts=url.pathname.replace(/\/$/,'').slice(1).split('/').map(decodeURIComponent);
    if(parts.some(p=>!p||p==='.'||p==='..'||p.includes('\\')))return;
    const repo=repositoryName(parts.slice(0,2).join('/'));
    if(parts.length===2&&!url.hash)return {repo,url:url.href};
    if(!['blob','tree'].includes(parts[2])||parts.length<4||parts[2]==='blob'&&parts.length<5)return;
    // 编码的斜杠只能出现在版本段；文件名不应含斜杠。
    if(parts.slice(4).some(p=>p.includes('/')))return;
    return {repo,url:url.href,kind:parts[2],refPath:parts.slice(3).join('/'),anchor:url.hash.slice(1)||undefined};
  }catch{return;}
}
export function githubReaderLink(href:string,base=location.href){
  const target=githubReadingTarget(href);if(!target)return;
  const url=new URL(base);url.search='';url.hash='';
  url.searchParams.set('github',target.url);
  return url.href;
}
export function resolveGithubReadingTarget(href:string,branches:readonly {name:string}[]):ReadingTarget|undefined{
  const parsed=githubReadingTarget(href);if(!parsed)return;
  if(!parsed.refPath)return {repo:parsed.repo};
  const [first,...rest]=parsed.refPath.split('/');
  if(/^[0-9a-f]{40}$/i.test(first)){
    if(parsed.kind==='blob'&&!rest.length)return;
    return {repo:parsed.repo,commit:first.toLowerCase(),path:rest.join('/'),anchor:parsed.anchor};
  }
  const branch=[...branches].filter(b=>parsed.refPath===b.name||parsed.refPath!.startsWith(b.name+'/')).sort((a,b)=>b.name.length-a.name.length)[0];
  if(!branch)return;
  const path=parsed.refPath.slice(branch.name.length).replace(/^\//,'');
  if(parsed.kind==='blob'&&!path)return;
  return {repo:parsed.repo,branch:branch.name,path,anchor:parsed.anchor};
}
