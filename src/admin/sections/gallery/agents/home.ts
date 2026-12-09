import { browserDemoStore } from '../../../../shared/gallery/agents/demo-store';
import { mockHome } from './detail-mock';
import { formatProgress } from '../../../../shared/gallery/progress';

export function mountGallery(root: HTMLElement) {
  const find=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
  const list=find('[data-home-works]');
  const error=find('[data-home-error]');
  try {
    const works=mockHome();
    for(const work of works) {
      const experience=[...work.experiences].sort((a,b)=>b.startedAt.localeCompare(a.startedAt))[0];
      const href=(root.dataset.base??'')+'/gallery/work/?id='+encodeURIComponent(work.id);
      if(experience && !experience.completedAt && work.progressScale) {
        const row=find<HTMLTemplateElement>('[data-progress-template]').content.firstElementChild!.cloneNode(true) as HTMLElement;
        const control=row.querySelector<HTMLElement>('progress-control')!;
        const initial=experience.records.at(-1)?.progress??0;
        control.dataset.scale=JSON.stringify(work.progressScale);
        control.dataset.initial=String(initial);
        control.dataset.workId=work.id;
        control.dataset.experienceStart=experience.startedAt;
        const title=control.querySelector<HTMLAnchorElement>('h2 a')!;
        title.textContent=work.title; title.href=href;
        control.querySelector('[data-number]')!.textContent=String(initial);
        for(const suffix of control.querySelectorAll('.progress-suffix')) suffix.textContent=formatProgress(0,work.progressScale).slice(1);
        list.append(row);
      } else {
        const row=find<HTMLTemplateElement>('[data-simple-template]').content.firstElementChild!.cloneNode(true) as HTMLElement;
        const title=row.querySelector<HTMLAnchorElement>('[data-title]')!;
        title.textContent=work.title; title.href=href;
        row.querySelector('[data-state]')!.textContent=!experience?'尚未开始':experience.completedAt?'✓ 已完成':'已开始';
        list.append(row);
      }
    }
    find('[data-home-empty]').hidden=works.length!==0;
  } catch(e) { error.textContent='无法读取模拟数据：'+(e as Error).message; }
  find<HTMLButtonElement>('[data-reset]').onclick=()=>{
    if(!confirm('清除本浏览器的模拟操作，恢复初始示例？')) return;
    try { browserDemoStore().reset(); location.reload(); }
    catch(e) { error.textContent=(e as Error).message; }
  };
  window.addEventListener('pageshow',event=>{ if(event.persisted) location.reload(); });
}
