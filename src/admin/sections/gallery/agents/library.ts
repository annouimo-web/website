import { mockLibrary } from './detail-mock';
import { filterWorks } from './library-model';
import { experienceMark } from './work-reference';

export function mountLibrary(root: HTMLElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  // 模拟数据与详情共用 ID；接入后端后只需替换这次列表读取。
  const works = mockLibrary();
  const search = find<HTMLInputElement>('[data-search]');
  const type = find<HTMLSelectElement>('[data-type]');
  const experience = find<HTMLSelectElement>('[data-experience]');
  const list = find<HTMLUListElement>('[data-list]');
  const template = find<HTMLTemplateElement>('[data-row]');
  const count = find('[data-count]');
  const empty = find('[data-empty]');
  for (const value of [...new Set(works.map(work => work.type))].sort((a,b) => a.localeCompare(b,'zh-CN'))) {
    type.add(new Option(value,value));
  }

  function render() {
    const filtered = filterWorks(works,{query:search.value,type:type.value,experience:experience.value});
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
      const mark = experienceMark(work);
      if (mark) {
        const node = get('[data-mark]');
        node.textContent = mark.symbol;
        node.setAttribute('role','img');
        node.setAttribute('aria-label',mark.label);
        node.title = mark.label;
        node.hidden = false;
      }
      fragment.append(row);
    }
    list.replaceChildren(fragment);
  }
  // URL 保存筛选条件，使详情页返回时仍能找到原来的结果。
  function restore() {
    const params = new URLSearchParams(location.search);
    search.value = params.get('q') ?? '';
    type.value = params.get('type') ?? '';
    experience.value = params.get('experience') ?? '';
    render();
  }
  function update() {
    const url = new URL(location.href);
    for (const [key,value] of [['q',search.value],['type',type.value],['experience',experience.value]]) {
      if (value) url.searchParams.set(key,value); else url.searchParams.delete(key);
    }
    history.replaceState(history.state,'',url);
    render();
  }
  search.addEventListener('input',update);
  type.addEventListener('change',update);
  experience.addEventListener('change',update);
  window.addEventListener('pageshow',restore);
  restore();
}
