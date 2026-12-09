import { currentProgress, startExperience, recordProgress, type DetailExperience } from './detail-model';
import { updateProgressBar } from './progress-bar';
import { saveDemoWork } from '../../../../shared/gallery/agents/demo-store';
import { mockDetail } from './detail-mock';
import { formatProgress, parseProgress } from './progress';

const dateText = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value :
  new Intl.DateTimeFormat('sv-SE', { year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date(value));
const now = () => new Date().toISOString();

export function mountWorkDetail(root: HTMLElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const params = new URLSearchParams(location.search);
  const back = find<HTMLAnchorElement>('[data-back]');
  const fromCollection = params.get('from') === 'collection';
  const fromLibrary = params.get('from') === 'library';
  back.href = (root.dataset.base ?? '') + (fromCollection ? '/gallery/collections/example/' : fromLibrary ? '/gallery/library/' : '/gallery/');
  back.textContent = fromCollection ? '‹ 返回原清单' : fromLibrary ? '‹ 返回搜索结果' : '‹ 返回陈列室';
  // 首页已有业务入口；只有保留具体来源及其筛选时才显示返回链接。
  find('[data-source-nav]').hidden = !fromCollection && !fromLibrary;
  // 直接访问时仍有确定的返回地址；从清单进入时使用浏览器历史恢复滚动位置。
  if (document.referrer && new URL(document.referrer).origin === location.origin && new URL(document.referrer).pathname === new URL(back.href).pathname && history.length > 1) back.onclick = event => {
    event.preventDefault(); history.back();
  };
  let work: ReturnType<typeof mockDetail>;
  try { work = mockDetail(params.get('id') ?? ''); } catch(e) {
    const error=find('[data-error]'); error.textContent='无法读取模拟数据：'+(e as Error).message; error.hidden=false; return;
  }
  if (!work) {
    const error = find('[data-error]');
    error.textContent = '未找到作品。请从首页、清单或作品库进入。';
    error.hidden = false;
    return;
  }
  const content = find('[data-content]');
  const title = find('#work-title');
  title.textContent = work.title;
  const crumb = document.getElementById('gallery-object-crumb');
  if (crumb) crumb.textContent = work.title;
  document.title = work.title + ' · 陈列室';
  find('[data-meta]').textContent = [work.type, work.creator, work.year].filter(x => x !== null).join(' · ');
  content.hidden = false;
  const home = find<HTMLButtonElement>('[data-home]');
  const start = find<HTMLButtonElement>('[data-start]');
  const feedback = find('[data-feedback]');
  const list = find('[data-experiences]');
  const template = find<HTMLTemplateElement>('[data-experience-template]');
  let previous = structuredClone(work);
  function persist() {
    try { saveDemoWork(work!, previous); previous=structuredClone(work!); return true; }
    catch(error) {
      work=structuredClone(previous);
      feedback.textContent='未保存：'+(error as Error).message;
      renderExperiences(); return false;
    }
  }
  window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});

  function updateActions() {
    home.textContent = work!.inHome ? '移出首页' : '加入首页';
    start.textContent = work!.experiences.length ? '再次开始' : '开始';
    start.hidden = work!.experiences.some(e => e.completedAt === null);
  }
  home.onclick = () => {
    work!.inHome = !work!.inHome;
    if(!persist()) return;
    updateActions();
    feedback.textContent = work!.inHome ? '已模拟加入首页' : '已模拟移出首页';
  };
  start.onclick = () => {
    if (!startExperience(work!,now())) return;
    if (!persist()) return;
    feedback.textContent = '已模拟开始';
    renderExperiences();
  };

  function renderExperiences() {
    list.replaceChildren();
    updateActions();
    if (!work!.experiences.length) {
      const empty = document.createElement('p');
      empty.className = 'meta'; empty.textContent = '尚无记录';
      list.append(empty);
      return;
    }
    const ordered = [...work!.experiences].sort((a,b) => b.startedAt.localeCompare(a.startedAt));
    ordered.forEach((experience, index) => {
      const section = template.content.firstElementChild!.cloneNode(true) as HTMLDetailsElement;
      section.open = index === 0;
      const get = <T extends HTMLElement = HTMLElement>(selector: string) => section.querySelector<T>(selector)!;
      get('[data-period]').textContent = dateText(experience.startedAt) +
        (experience.completedAt ? ' — ' + dateText(experience.completedAt) : ' 起');
      const progress = currentProgress(experience);
      get('[data-position]').textContent = [
        progress !== null && work!.progressScale ? formatProgress(progress, work!.progressScale) : '',
        experience.completedAt ? '✓' : '',
      ].filter(Boolean).join(' · ');
      if (experience.completedAt) get('[data-position]').setAttribute('aria-label',
        get('[data-position]').textContent!.replace('✓','已完成'));
      updateProgressBar(get('[data-bar]'), progress, work!.progressScale?.total ?? null);
      const historyList = get<HTMLDListElement>('[data-history]');
      for (const record of [...experience.records].reverse()) {
        const time = document.createElement('dt'); time.textContent = dateText(record.occurredAt);
        const value = document.createElement('dd'); value.textContent = record.progress + (work!.progressScale?.unit === '%' ? '%' : ' ' + (work!.progressScale?.unit ?? ''));
        historyList.append(time,value);
      }
      get('[data-empty]').hidden = experience.records.length !== 0;
      if (!experience.completedAt) bindActive(experience, get);
      list.append(section);
    });
  }

  function bindActive(experience: DetailExperience, get: <T extends HTMLElement = HTMLElement>(selector:string)=>T) {
    get('[data-active-actions]').hidden = false;
    const edit = get<HTMLButtonElement>('[data-edit]');
    const form = get<HTMLFormElement>('[data-progress-form]');
    const input = form.elements.namedItem('progress') as HTMLInputElement;
    const error = get('[data-progress-error]');
    edit.hidden = !work!.progressScale;
    edit.onclick = () => {
      form.hidden = false;
      input.value = currentProgress(experience)?.toString() ?? '';
      get('[data-unit]').textContent = '当前位置（' + work!.progressScale!.unit + '）';
      error.textContent = '';
      input.focus(); input.select();
    };
    get<HTMLButtonElement>('[data-cancel-progress]').onclick = () => { form.hidden = true; edit.focus(); };
    form.onsubmit = event => {
      event.preventDefault();
      if (parseProgress(input.value, work!.progressScale!) === null) {
        error.textContent = '请输入有效范围内的数值'; return;
      }
      if (!recordProgress(experience, work!.progressScale, input.value, now())) { error.textContent = '进度未变化'; return; }
      if(!persist()) return;
      feedback.textContent = '已模拟记录进度';
      renderExperiences();
    };
    get<HTMLButtonElement>('[data-complete]').onclick = () => {
      experience.completedAt = now();
      if(!persist()) return;
      feedback.textContent = '已模拟完成；首页不自动移除';
      renderExperiences();
    };
  }
  renderExperiences();
}
