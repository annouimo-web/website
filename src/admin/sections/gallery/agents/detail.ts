import { updateProgressBar } from './progress-bar';
import { change, galleryPreview } from '../../../../shared/gallery/agents/api';
import { describeWorks, loadView, type ViewWork } from './view-data';
import { formatProgress, parseProgress } from './progress';

const dateText = (value: string | null) => value === null ? '日期未知' : /^\d{4}-\d{2}-\d{2}$/.test(value) ? value :
  new Intl.DateTimeFormat('sv-SE', { year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date(value));

async function mutatePreview(action: string, id: string, experienceId?: string, value?: number) {
  const [{ browserDemoStore }, { recordProgress, startExperience }] = await Promise.all([
    import('../../../../shared/gallery/agents/demo-store'), import('./detail-model'),
  ]);
  const store = browserDemoStore(), previous = store.read().find(w => w.id === id);
  if (!previous) throw Error('作品不存在');
  const work = structuredClone(previous);
  const now = new Date().toISOString();
  if (action === 'home-add' || action === 'home-remove') work.inHome = action === 'home-add';
  else if (action === 'start') {
    if (!startExperience(work, now)) return false;
  } else {
    const e = work.experiences.find(x => id + '/' + x.startedAt === experienceId);
    if (!e) throw Error('经历已变化，请刷新');
    if (action === 'complete') e.completedAt = now;
    else if (!recordProgress(e, work.progressScale, String(value), now)) return false;
  }
  store.save(work, previous);
  return true;
}

export async function mountWorkDetail(root: HTMLElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const params = new URLSearchParams(location.search), id = params.get('id') ?? '';
  const back = find<HTMLAnchorElement>('[data-back]');
  const fromCollection = params.get('from') === 'collection', fromLibrary = params.get('from') === 'library';
  const collectionPath = galleryPreview ? '/gallery/collections/example/' :
    '/gallery/collections/item/?id=' + encodeURIComponent(params.get('collection') ?? '');
  back.href = (root.dataset.base ?? '') + (fromCollection ? collectionPath : fromLibrary ? '/gallery/library/' : '/gallery/');
  back.textContent = fromCollection ? '‹ 返回原清单' : fromLibrary ? '‹ 返回搜索结果' : '‹ 返回陈列室';
  find('[data-source-nav]').hidden = !fromCollection && !fromLibrary;
  if (document.referrer && new URL(document.referrer).origin === location.origin &&
      new URL(document.referrer).pathname === new URL(back.href).pathname && history.length > 1) back.onclick = event => {
    event.preventDefault(); history.back();
  };
  const error = find('[data-error]');
  const content = find('[data-content]');
  const home = find<HTMLButtonElement>('[data-home]');
  const start = find<HTMLButtonElement>('[data-start]');
  const feedback = find('[data-feedback]');
  const list = find('[data-experiences]');
  const template = find<HTMLTemplateElement>('[data-experience-template]');
  let work: ViewWork;
  let busy = false;
  async function reload() {
    const current = describeWorks(await loadView('work', id)).find(w => w.id === id);
    if (!current) throw new Error('未找到作品。请从首页、清单或作品库进入。');
    work = current;
    find('#work-title').textContent = work.title;
    const crumb = document.getElementById('gallery-object-crumb');
    if (crumb) crumb.textContent = work.title;
    document.title = work.title + ' · 陈列室';
    find('[data-meta]').textContent = [work.type, work.creator, work.year].filter(x => x !== null).join(' · ');
    content.hidden = true;
    renderExperiences();
    content.hidden = false;
  }
  error.hidden = false;
  error.textContent = '正在读取作品…';
  try { await reload(); error.hidden = true; }
  catch (e) { error.textContent = (e as Error).message; return; }
  window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});

  async function mutate(action: string, message: string, experience?: ViewWork['experiences'][number], progress?: number) {
    if (busy) return;
    busy = true;
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('button')];
    buttons.forEach(button => { button.disabled = true; });
    let confirmed = false;
    try {
      const applied = galleryPreview ? await mutatePreview(action, id, experience?.id, progress)
        : (await change(action, ...(action === 'progress' ? [experience!.id, progress] : [experience?.id ?? id]))).result;
      confirmed = action !== 'progress' || !!applied;
      await reload();
      feedback.textContent = confirmed ? (galleryPreview ? message.replace('已', '已模拟') : message) : '进度未变化';
    } catch (e) {
      feedback.textContent = (confirmed ? '操作已确认，请刷新读取最新数据：' : '未能确认操作：') + (e as Error).message;
    } finally {
      busy = false;
      buttons.forEach(button => { button.disabled = false; });
    }
  }
  home.onclick = () => void mutate(work.inHome ? 'home-remove' : 'home-add', work.inHome ? '已移出首页' : '已加入首页');
  start.onclick = () => void mutate('start', '已开始');

  function renderExperiences() {
    list.replaceChildren();
    home.textContent = work.inHome ? '移出首页' : '加入首页';
    start.textContent = work.experiences.length ? '再次开始' : '开始';
    start.hidden = work.experiences.some(e => !e.completed);
    if (!work.experiences.length) {
      const empty = document.createElement('p');
      empty.className = 'meta'; empty.textContent = '尚无记录';
      list.append(empty);
    }
    for (const [index, experience] of work.experiences.entries()) {
      const section = template.content.firstElementChild!.cloneNode(true) as HTMLDetailsElement;
      section.open = index === 0;
      const get = <T extends HTMLElement = HTMLElement>(selector: string) => section.querySelector<T>(selector)!;
      const progress = experience.records[0]?.progress ?? null;
      get('[data-period]').textContent = (experience.startedAt ? dateText(experience.startedAt) : '开始日期未知') +
        (experience.completed ? ' — ' + (experience.completedAt ? dateText(experience.completedAt) : '完成日期未知') : experience.startedAt ? ' 起' : '');
      get('[data-position]').textContent = [
        progress !== null && work.progressScale ? formatProgress(progress, work.progressScale) : '',
        experience.completed ? '✓' : '',
      ].filter(Boolean).join(' · ');
      if (experience.completed) get('[data-position]').setAttribute('aria-label',
        get('[data-position]').textContent!.replace('✓','已完成'));
      updateProgressBar(get('[data-bar]'), progress, work.progressScale?.total ?? null);
      const historyList = get<HTMLDListElement>('[data-history]');
      for (const record of experience.records) {
        const time = document.createElement('dt'); time.textContent = dateText(record.occurredAt);
        const value = document.createElement('dd');
        const unit = work.progressScale?.unit;
        value.textContent = String(record.progress) + (unit && unit !== '%' ? ' ' + unit : unit ?? '');
        historyList.append(time,value);
      }
      get('[data-empty]').hidden = experience.records.length !== 0;
      if (!experience.completed) {
        get('[data-active-actions]').hidden = false;
        const edit = get<HTMLButtonElement>('[data-edit]');
        const form = get<HTMLFormElement>('[data-progress-form]');
        const input = form.elements.namedItem('progress') as HTMLInputElement;
        const message = get('[data-progress-error]');
        edit.hidden = !work.progressScale;
        edit.onclick = () => {
          form.hidden = false; input.value = progress?.toString() ?? '';
          get('[data-unit]').textContent = '当前位置（' + work.progressScale!.unit + '）';
          message.textContent = ''; input.focus(); input.select();
        };
        get<HTMLButtonElement>('[data-cancel-progress]').onclick = () => { form.hidden = true; edit.focus(); };
        form.onsubmit = event => {
          event.preventDefault();
          const parsed = work.progressScale && parseProgress(input.value, work.progressScale);
          if (parsed === null) { message.textContent = '请输入有效范围内的数值'; return; }
          void mutate('progress', '已记录进度', experience, parsed);
        };
        get<HTMLButtonElement>('[data-complete]').onclick = () => void mutate('complete', '已完成；首页不自动移除', experience);
      }
      list.append(section);
    }
  }
}
