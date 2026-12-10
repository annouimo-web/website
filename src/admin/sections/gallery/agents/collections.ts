import { saveCollection, readCollections, type Collection } from '../../../../shared/gallery/agents/api';
import { fillWorkReferences } from './work-reference';
import { renderCollectionMarkdown } from './collection-markdown';
import { describeWorks, loadView } from './view-data';

export async function mountCollections(root: HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>('[data-' + name + ']')!;
  const base = root.dataset.base ?? '';
  const id = new URLSearchParams(location.search).get('id');
  const status = get('collection-status');
  const form = get<HTMLFormElement>('collection-form');
  const mode = root.dataset.collections;
  let selected: Collection | undefined;
  let busy = false;

  function openEditor() {
    form.hidden = false;
    (form.elements.namedItem('name') as HTMLInputElement).value = selected?.name ?? '';
    (form.elements.namedItem('content') as HTMLTextAreaElement).value = selected?.content ?? '';
    (form.elements.namedItem('name') as HTMLInputElement).focus();
  }

  async function render() {
    if (mode === 'list') {
      const collections = await readCollections();
      for (const [group, archived] of [['active', false], ['archived', true]] as const) {
        const items = collections.filter(c => c.archived === archived);
        const list = get('collection-' + group);
        list.replaceChildren();
        for (const item of items) {
          const li = document.createElement('li'), a = document.createElement('a');
          li.className = 'publication-entry';
          a.href = base + '/gallery/collections/item/?id=' + encodeURIComponent(item.id);
          a.textContent = item.name;
          li.append(a); list.append(li);
        }
        list.hidden = !items.length;
      }
      get('collection-empty').hidden = collections.length !== 0;
      get('collection-archive-label').hidden = !collections.some(c => c.archived);
      return;
    }
    if (!id) throw new Error('清单不存在');
    const data = await loadView('collection', id);
    selected = data.collections.find(item => item.id === id);
    if (!selected) throw new Error('清单不存在');
    get('collection-title').textContent = selected.name;
    const crumb = document.getElementById('gallery-object-crumb');
    if (crumb) crumb.textContent = selected.name;
    document.title = selected.name + ' · 陈列室';
    const markdown = get('collection-content');
    markdown.replaceChildren();
    await renderCollectionMarkdown(selected.content, markdown, workId => {
      const mark = document.createElement('span');
      mark.className = 'work-reference';
      mark.dataset.workId = workId;
      return mark;
    }, true);
    fillWorkReferences(markdown, describeWorks(data), workId => base + '/gallery/work/?id=' +
      encodeURIComponent(workId) + '&from=collection&collection=' + encodeURIComponent(id!));
    for (const anchor of markdown.querySelectorAll('[data-markdown-link]')) {
      // A work reference already supplies the actionable link.
      if (anchor.querySelector('[data-work-id] a')) anchor.replaceWith(...anchor.childNodes);
    }
    const anchors = new Map<string, number>();
    const sections = [...markdown.querySelectorAll<HTMLHeadingElement>('h2')];
    const toc = get('collection-toc');
    const links = toc.querySelector('ul')!;
    links.replaceChildren();
    for (const heading of sections) {
      const title = heading.textContent ?? '';
      const stem = title.toLowerCase().trim().replace(/[^\p{L}\p{N} -]/gu, '').replace(/ +/g, '-') || 'section';
      const count = anchors.get(stem) ?? 0;
      anchors.set(stem, count + 1);
      heading.id = count ? stem + '-' + count : stem;
      const item = document.createElement('li'), link = document.createElement('a');
      link.href = '#' + encodeURIComponent(heading.id);
      link.textContent = title;
      item.append(link); links.append(item);
    }
    toc.hidden = sections.length < 2;
    get('collection-toc-count').textContent = sections.length + ' 节';
    get('collection-view').hidden = false;
    get('collection-archive').textContent = selected.archived ? '恢复清单' : '归档清单';
  }
  status.textContent = '正在读取清单…';
  try { await render(); status.textContent = ''; }
  catch (error) { status.textContent = (error as Error).message; return; }

  async function save(work: () => Promise<void>) {
    if (busy) return;
    busy = true;
    for (const button of root.querySelectorAll<HTMLButtonElement>('button')) button.disabled = true;
    try { await work(); }
    catch (error) { status.textContent = '操作未能确认：' + (error as Error).message; }
    finally {
      busy = false;
      for (const button of root.querySelectorAll<HTMLButtonElement>('button')) button.disabled = false;
    }
  }

  get<HTMLButtonElement>('collection-edit').onclick = openEditor;
  get<HTMLButtonElement>('collection-cancel').onclick = () => { form.hidden = true; };
  const archive = get<HTMLButtonElement>('collection-archive');
  if (archive) archive.onclick = () => void save(async () => {
    await saveCollection({ ...selected!, archived: !selected!.archived });
    get<HTMLDetailsElement>('collection-menu').open=false;
    status.textContent = selected!.archived ? '已恢复清单' : '已归档清单';
    await render();
  });
  form.onsubmit = event => {
    event.preventDefault();
    const fields = new FormData(form);
    const values = { name: String(fields.get('name')).trim(), content: String(fields.get('content')), archived: selected?.archived ?? false };
    if (!values.name) return;
    void save(async () => {
      if (!selected) {
        const result = await saveCollection(values);
        location.assign(base + '/gallery/collections/item/?id=' + encodeURIComponent(result.id));
        return;
      }
      await saveCollection({ ...values, id: selected.id });
      status.textContent = '已保存清单';
      form.hidden = true;
      await render();
    });
  };
}
