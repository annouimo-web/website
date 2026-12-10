// 凭证单独保存在当前浏览器，不进入阅读设置、Git 对象缓存或分享链接。
const key='annouimo.reader.github-token.v1';
export function loadToken(){
  try{const token=localStorage.getItem(key)?.trim()??'';return /^[A-Za-z0-9_]+$/.test(token)?token:'';}
  catch{return '';}
}
export function saveToken(token:string){
  try{if(token)localStorage.setItem(key,token);else localStorage.removeItem(key);return true;}
  catch{return false;}
}
