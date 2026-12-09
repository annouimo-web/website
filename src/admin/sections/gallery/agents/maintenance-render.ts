import { fromMarkdown } from 'mdast-util-from-markdown';
import { kinds, type Review, type Entity } from './maintenance-mock.ts';
const groups={workTypes:'作品类型',works:'作品',experiences:'经历',progressRecords:'进度记录',collections:'清单'};
const labels:Record<string,string>={id:'ID',name:'名称',title:'名称',typeId:'类型',creator:'创作者',releaseYear:'发行年份',progressScale:'计量方式',workId:'作品',startedAt:'开始时间',completed:'完成事实',completedAt:'完成时间',experienceId:'经历',occurredAt:'记录时间',progress:'进度',content:'正文',archived:'归档'};
export function el(tag:string,text?:string,cls?:string){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
const lookup=(items:Entity[],id:unknown)=>items.find(x=>x.id===id);
const title=(review:Review,id:unknown,side:'before'|'after')=>String(lookup(review[side].works,id)?.title??lookup(review[side==='before'?'after':'before'].works,id)?.title??id);
const expTitle=(review:Review,id:unknown,side:'before'|'after')=>{
  const e=lookup(review[side].experiences,id)??lookup(review[side==='before'?'after':'before'].experiences,id);
  return e?title(review,e.workId,side)+' · '+(e.startedAt?String(e.startedAt).slice(0,10):'开始日期未知'):String(id);
};
type Node={type:string;value?:string;depth?:number;ordered?:boolean;start?:number|null;children?:Node[];position?:{start:{offset?:number};end:{offset?:number}};alt?:string;url?:string};
function markdown(content:string,review:Review,side:'before'|'after'){
  const root=el('div',undefined,'prose maintenance-markdown');
  // 只通过 DOM 文本节点渲染 CommonMark，禁止原始 HTML、远程资源与链接跳转。
  function visit(n:Node,parent:HTMLElement){
    if(n.type==='text'){
      const source=content.slice(n.position?.start.offset,n.position?.end.offset);
      const value=n.value??'';
      let offset=0;
      for(const match of value.matchAll(/\{\{work:([^{}\r\n]+)\}\}/g)){
        const literal=match[0];
        if(!source.includes(literal)||source.includes('\\'+literal))continue;
        parent.append(document.createTextNode(value.slice(offset,match.index)));
        parent.append(el('span',title(review,match[1],side)));
        offset=match.index!+literal.length;
      }
      parent.append(document.createTextNode(value.slice(offset)));return;
    }
    if(n.type==='inlineCode'){parent.append(el('code',n.value??''));return;}
    if(n.type==='code'){const pre=el('pre');pre.append(el('code',n.value??''));parent.append(pre);return;}
    if(n.type==='html'){parent.append(document.createTextNode(n.value??''));return;}
    if(n.type==='image'){parent.append(document.createTextNode(n.alt??''));return;}
    const tags:Record<string,string>={paragraph:'p',strong:'strong',emphasis:'em',listItem:'li',blockquote:'blockquote',thematicBreak:'hr',break:'br',link:'span',linkReference:'span'};
    const tag=n.type==='heading'?'h'+Math.min(6,Math.max(3,n.depth??3)):n.type==='list'?(n.ordered?'ol':'ul'):tags[n.type];
    const target=tag?el(tag):parent;
    if(n.type==='list'&&n.ordered&&n.start)target.setAttribute('start',String(n.start));
    for(const child of n.children??[])visit(child,target);
    if(target!==parent)parent.append(target);
  }
  visit(fromMarkdown(content) as Node,root);return root;
}
function value(field:string,v:unknown,review:Review,side:'before'|'after'):HTMLElement{
  if(field==='content'&&typeof v==='string')return markdown(v,review,side);
  if(v===null||v===undefined)return el('span','未知 / 未填写');
  if(field==='typeId')return el('span',String(lookup(review[side].workTypes,v)?.name??v));
  if(field==='workId')return el('span',title(review,v,side));
  if(field==='experienceId')return el('span',expTitle(review,v,side));
  if(field==='completed')return el('span',v?'已完成':'未完成');
  if(field==='archived')return el('span',v?'已归档':'未归档');
  if(field==='progressScale'&&typeof v==='object'){const s=v as {unit:string;total:number|null};return el('span',s.unit+' · 总量 '+(s.total??'未知'));}
  return el('span',typeof v==='object'?JSON.stringify(v):String(v));
}
export function renderDifference(root:HTMLElement,review:Review){
  root.replaceChildren();
  for(const kind of kinds){
    const deltas=review.difference.entities.filter(x=>x.kind===kind);
    if(!deltas.length)continue;
    const group=el('section',undefined,'maintenance-group');group.append(el('h3',groups[kind]));
    for(const d of deltas){
      const item=el('article',undefined,'maintenance-item');
      const row=el('div',undefined,'maintenance-item-title');
      const x=d.after??d.before!;const side=d.after?'after':'before';
      const name=kind==='experiences'?title(review,x.workId,side):kind==='progressRecords'?expTitle(review,x.experienceId,side):String(x.title??x.name??x.id);
      const op=d.before?(d.after?'update':'delete'):'create';
      const mark=el('span',{create:'新增',update:'修改',delete:'删除'}[op],'maintenance-operation');mark.dataset.operation=op;
      row.append(el('strong',name),mark);item.append(row);
      // ID 始终可见，便于区分同名对象和把错误反馈给 AI。
      item.append(el('p',d.id,'meta'));
      const fields=el('dl',undefined,'maintenance-fields');
      for(const field of Object.keys(x)){
        if(field==='id')continue;
        const old=d.before?.[field],next=d.after?.[field];
        if(d.before&&d.after&&JSON.stringify(old)===JSON.stringify(next))continue;
        const dd=el('dd');fields.append(el('dt',labels[field]??field),dd);
        if(d.before&&d.after){
          const a=value(field,old,review,'before');if(field!=='content')a.classList.add('maintenance-old');
          if(field==='content'){dd.append(el('p','修改前','meta'),a,el('p','修改后','meta'),value(field,next,review,'after'));}
          else dd.append(a,el('span','→','maintenance-arrow'),value(field,next,review,'after'));
        }else dd.append(value(field,x[field],review,side));
      }
      item.append(fields);group.append(item);
    }root.append(group);
  }
  if(review.difference.home){
    const group=el('section',undefined,'maintenance-group');group.append(el('h3','首页'));
    for(const side of ['before','after'] as const){
      group.append(el('p',side==='before'?'调整前':'调整后','meta'));
      const ol=el('ol');for(const id of review.difference.home[side])ol.append(el('li',title(review,id,side)));
      if(!ol.children.length)group.append(el('p','空首页'));else group.append(ol);
    }root.append(group);
  }
  if(review.difference.reinterpretedProgress.length){
    const group=el('section',undefined,'maintenance-group');group.append(el('h3','需核查的进度单位变化'));
    for(const r of review.difference.reinterpretedProgress)group.append(el('p',r.id+'：'+r.value+' '+r.oldUnit+' → '+r.value+' '+r.newUnit));
    root.append(group);
  }
  if(!root.children.length)root.append(el('p','没有实际数据变化。','meta'));
}
