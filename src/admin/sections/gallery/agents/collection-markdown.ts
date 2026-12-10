import { createRuntimeMarkdown, enableRuntimeMath } from '../../../../shared/markdown/runtime.ts';
import { highlightBlock } from '../../../../shared/highlight/runtime.ts';

function parser(links:boolean) {
  const md=createRuntimeMarkdown();
  const validate=md.validateLink.bind(md);
  md.validateLink=(url:string)=>validate(url)&&(!/^[a-z][a-z0-9+.-]*:/i.test(url)||/^(https?:|mailto:)/i.test(url));
  // 只在普通 inline 文本匹配；转义、代码、链接目标由 Markdown-it 原规则处理。
  md.inline.ruler.before('text','gallery-work',(state,silent)=>{
    const match=/^\{\{work:([^{}\r\n]+)\}\}/.exec(state.src.slice(state.pos));
    if(!match)return false;
    if(!silent){const token=state.push('gallery-work','span',0);token.content=match[1];}
    state.pos+=match[0].length;return true;
  });
  md.renderer.rules['gallery-work']=(tokens,i)=>'<span data-gallery-marker="'+md.utils.escapeHtml(tokens[i].content)+'"></span>';
  // 保持清单与维护审核不自动访问第三方图片。
  md.renderer.rules.image=(tokens,i,options,env,self)=>md.utils.escapeHtml(self.renderInlineAsText(tokens[i].children??[],options,env));
  if(!links){md.renderer.rules.link_open=()=>'<span>';md.renderer.rules.link_close=()=>'</span>';}
  else md.renderer.rules.link_open=(tokens,i,options,env,self)=>{
    tokens[i].attrSet('data-markdown-link','');return self.renderToken(tokens,i,options);
  };
  return md;
}

export async function renderCollectionMarkdown(source:string,root:HTMLElement,reference:(id:string)=>Node,links=false) {
  const md=parser(links);
  if(source.includes('$'))await enableRuntimeMath(md);
  const template=document.createElement('template');
  template.innerHTML=md.render(source);
  for(const mark of template.content.querySelectorAll<HTMLElement>('[data-gallery-marker]'))mark.replaceWith(reference(mark.dataset.galleryMarker??''));
  for(const heading of template.content.querySelectorAll('h1')){
    const h=document.createElement('h2');h.append(...heading.childNodes);heading.replaceWith(h);
  }
  for(const table of template.content.querySelectorAll('table')){
    const wrapper=document.createElement('div');wrapper.className='table-scroll';wrapper.tabIndex=0;
    wrapper.setAttribute('role','region');wrapper.setAttribute('aria-label','表格');table.replaceWith(wrapper);wrapper.append(table);
  }
  root.replaceChildren(template.content);
  for(const pre of root.querySelectorAll<HTMLPreElement>('pre')){
    const language=[...(pre.querySelector('code')?.classList??[])].find(c=>c.startsWith('language-'));
    if(language)void highlightBlock(pre,language.slice(9));
  }
}
