import { galleryPreview } from '../../../../shared/gallery/agents/api';
import { describeWorks, loadView } from './view-data';
import { formatProgress } from '../../../../shared/gallery/progress';

export async function mountGallery(root: HTMLElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const list = find('[data-home-works]');
  const error = find('[data-home-error]');
  async function render() {
    const data = await loadView('home');
    const byId = new Map(describeWorks(data).map(work => [work.id, work]));
    const ids = data.home.workIds;
    const fragment = document.createDocumentFragment();
    for (const id of ids) {
      const work = byId.get(id)!;
      const experience = work.experiences.find(e => !e.completed) ?? work.experiences[0];
      const href = (root.dataset.base ?? '') + '/gallery/work/?id=' + encodeURIComponent(id);
      let row: HTMLElement;
      if (experience && !experience.completed && work.progressScale) {
        row = find<HTMLTemplateElement>('[data-progress-template]').content.firstElementChild!.cloneNode(true) as HTMLElement;
        const control = row.querySelector<HTMLElement>('progress-control')!;
        const initial = experience.records[0]?.progress ?? 0;
        Object.assign(control.dataset, {
          scale: JSON.stringify(work.progressScale), initial: String(initial), workId: id,
          experienceId: experience.id, experienceStart: experience.startedAt ?? '',
          progressRecords: JSON.stringify(experience.records),
        });
        const title = control.querySelector<HTMLAnchorElement>('h2 a')!;
        title.textContent = work.title; title.href = href;
        control.querySelector('[data-number]')!.textContent = String(initial);
        for (const suffix of control.querySelectorAll('.progress-suffix')) suffix.textContent = formatProgress(0,work.progressScale).slice(1);
      } else {
        row = find<HTMLTemplateElement>('[data-simple-template]').content.firstElementChild!.cloneNode(true) as HTMLElement;
        const title = row.querySelector<HTMLAnchorElement>('[data-title]')!;
        title.textContent = work.title; title.href = href;
        row.querySelector('[data-state]')!.textContent = !experience ? '尚未开始' : experience.completed ? '✓ 已完成' : '已开始';
      }
      fragment.append(row);
    }
    list.replaceChildren(fragment);
    find('[data-home-empty]').hidden = ids.length !== 0;
  }
  error.textContent = '正在读取首页…';
  try { await render(); error.textContent = ''; }
  catch(e) { error.textContent = '无法读取首页：' + (e as Error).message; }
  const reset = find<HTMLButtonElement>('[data-reset]');
  if (galleryPreview && reset) {
    try {
      const { browserDemoStore } = await import('../../../../shared/gallery/agents/demo-store');
      reset.onclick = () => {
        if (!confirm('清除本浏览器的模拟操作，恢复初始示例？')) return;
        try { browserDemoStore().reset(); location.reload(); }
        catch(e) { error.textContent = (e as Error).message; }
      };
      reset.disabled = false;
    } catch (e) { error.textContent = (e as Error).message; }
  }
  window.addEventListener('pageshow',event=>{ if(event.persisted) location.reload(); });
}
