/** 总量未知或没有记录时不展示比例；不推导完成状态。 */
export function updateProgressBar(bar: HTMLElement, progress: number | null, total: number | null, hide = false) {
  bar.hidden = hide || progress === null || total === null || total <= 0;
  const fill = bar.firstElementChild as HTMLElement;
  fill.style.width = (!bar.hidden ? Math.max(0,Math.min(100,progress! / total! * 100)) : 0) + '%';
  if (!bar.hidden && bar.getAttribute('role') === 'progressbar') {
    bar.setAttribute('aria-valuemin','0');
    bar.setAttribute('aria-valuemax',String(total));
    bar.setAttribute('aria-valuenow',String(progress));
  }
}
