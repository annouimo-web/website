export interface WorkReference {
  id: string;
  title: string;
  type: string;
  typeId?: string;
  experiences: { completedAt: string | null; completed?: boolean }[];
}

/** 经历标记由事实推导，不保存阅读状态，不标记尚无经历的作品。 */
export function experienceMark(work: WorkReference) {
  if (work.experiences.some(experience => experience.completed ?? experience.completedAt !== null)) {
    return { symbol: '✓', label: '曾经完成' };
  }
  if (work.experiences.length) return { symbol: '◐', label: '有经历，但未曾完成' };
  return null;
}

function span(className: string, text: string) {
  const node = document.createElement('span');
  node.className = className;
  node.textContent = text;
  return node;
}

/** 清单与作品库共用标记及无障碍语义。 */
export function fillExperienceMark(node: HTMLElement, work: WorkReference) {
  const mark = experienceMark(work);
  node.hidden = !mark;
  node.textContent = mark?.symbol ?? '';
  if (mark) {
    node.setAttribute('role','img');
    node.setAttribute('aria-label',mark.label);
    node.title = mark.label;
  } else {
    node.removeAttribute('role');
    node.removeAttribute('aria-label');
    node.removeAttribute('title');
  }
  return !!mark;
}

/** 保持引用为普通内联元素，不破坏外层 Markdown 的顺序与加粗。 */
export function fillWorkReferences(root: HTMLElement, works: readonly WorkReference[], href?: (id: string) => string) {
  const byId = new Map(works.map(work => [work.id, work]));
  for (const reference of root.querySelectorAll<HTMLElement>('[data-work-id]')) {
    const id = reference.dataset.workId ?? '';
    const work = byId.get(id);
    if (!work) {
      reference.replaceChildren(span('work-reference-missing', '无效作品引用：' + id));
      continue;
    }
    const title = href ? document.createElement('a') : span('work-reference-title', work.title);
    if (title instanceof HTMLAnchorElement) {
      title.className = 'work-reference-title';
      title.href = href(work.id);
      title.textContent = work.title;
    }
    const type = span('work-reference-type', work.type);
    reference.replaceChildren(title, type);
    const badge = span('work-reference-mark', '');
    if (fillExperienceMark(badge, work)) reference.append(badge);
  }
}
