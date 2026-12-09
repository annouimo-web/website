/** 用同一段连续数字序列表达窗口位移；动画层不参与点击或无障碍树。 */
export function slideWindow(
  cells: HTMLElement, layer: HTMLElement, previous: number[], next: number[],
  pitch: number, makeCell: (position: number) => HTMLButtonElement,
): () => void {
  const delta = next[0] - previous[0];
  if (!delta || !previous.length || !next.length || matchMedia('(prefers-reduced-motion: reduce)').matches
    || typeof layer.animate !== 'function') return () => {};

  // 相邻窗口共享交叠格子；大跨度跳转只呈现一屏的方向性过渡。
  const count = previous.length;
  const shift = Math.min(Math.abs(delta), count);
  const forward = delta > 0;
  const sequence = forward
    ? [...previous, ...next.slice(count - shift)]
    : [...next.slice(0, shift), ...previous];
  layer.replaceChildren(...sequence.map(position => {
    const button = makeCell(position);
    button.tabIndex = -1;
    return button;
  }));
  layer.hidden = false;
  cells.classList.add('is-moving');
  const from = forward ? 0 : -shift * pitch;
  const to = forward ? -shift * pitch : 0;
  const animation = layer.animate(
    [{ transform: 'translateX(' + from + 'px)' }, { transform: 'translateX(' + to + 'px)' }],
    { duration: 200, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'both' },
  );
  let active = true;
  const finish = () => {
    if (!active) return;
    active = false;
    animation.cancel();
    layer.hidden = true;
    layer.replaceChildren();
    cells.classList.remove('is-moving');
  };
  animation.onfinish = finish;
  animation.oncancel = finish;
  return finish;
}
