import '../../../../shared/design/controls/agents/select';
import type { AnnSelect } from '../../../../shared/design/controls/agents/select';
import { describeWorks, loadView } from './view-data';
import { filterWorks } from './library-model';
import { fillExperienceMark } from './work-reference';

export function mountLibrary(root: HTMLElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  let works: ReturnType<typeof describeWorks> = [];
  const search = find<HTMLInputElement>('[data-search]');
  const type = find<AnnSelect>('#library-type');
  const experience = find<AnnSelect>('#library-experience');
  const sort = find<AnnSelect>('#library-sort');
  const list = find<HTMLUListElement>('[data-list]');
  const template = find<HTMLTemplateElement>('[data-row]');
  const count = find('[data-count]');
  const empty = find('[data-empty]');


  function render() {
    const filtered = filterWorks(works,{query:search.value,type:type.value,experience:experience.value,sort:sort.value});
    count.textContent = filtered.length + ' / ' + works.length + ' 部作品';
    empty.hidden = filtered.length !== 0;
    const fragment = document.createDocumentFragment();
    for (const work of filtered) {
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
      const get = (selector:string) => row.querySelector<HTMLElement>(selector)!;
      row.querySelector('a')!.href = (root.dataset.base ?? '') + '/gallery/work/?id=' + encodeURIComponent(work.id) + '&from=library';
      get('[data-title]').textContent = work.title;
      get('[data-creator]').textContent = work.creator ?? '—';
      get('[data-year]').textContent = work.year?.toString() ?? '—';
      get('[data-work-type]').textContent = work.type;
      fillExperienceMark(get('[data-mark]'), work);
      fragment.append(row);
    }
    list.replaceChildren(fragment);
  }
  // URL 保存筛选条件，使详情页返回时仍能找到原来的结果。
  async function restore() {
    count.textContent = '正在读取作品库…';
    try {
      const data = await loadView('library');
      works = describeWorks(data);
      type.setOptions([{value:'',label:'全部类型'}, ...data.workTypes.map(t => ({ value: t.id, label: t.name }))]);
    } catch(error) { count.textContent=(error as Error).message; return; }
    const params = new URLSearchParams(location.search);
    search.value = params.get('q') ?? '';
    type.value = params.get('type') ?? '';
    experience.value = params.get('experience') ?? '';
    const order=params.get('sort')??'recent';sort.value=['recent','name','year'].includes(order)?order:'recent';
    render();
  }
  function update() {
    const url = new URL(location.href);
    for (const [key,value] of [['q',search.value],['type',type.value],['experience',experience.value],['sort',sort.value==='recent'?'':sort.value]]) {
      if (value) url.searchParams.set(key,value); else url.searchParams.delete(key);
    }
    history.replaceState(history.state,'',url);
    render();
  }
  search.addEventListener('input',update);
  type.addEventListener('change',update);
  experience.addEventListener('change',update);
  sort.addEventListener('change',update);
  window.addEventListener('pageshow', event => { if (event.persisted) void restore(); });
  restore();
}
