import { createProgressHistory, formatProgress, gridWindow, parseProgress, type ProgressScale } from './progress';

export function mountProgressControl(root: HTMLElement) {
  if (root.dataset.mounted) return;
  root.dataset.mounted = 'true';
  const find = <T extends HTMLElement>(name: string) => root.querySelector<T>('[data-' + name + ']')!;
  const scale: ProgressScale = JSON.parse(root.dataset.scale!);
  const history = createProgressHistory(Number(root.dataset.initial), scale);
  const value = find<HTMLButtonElement>('value');
  const editor = find<HTMLFormElement>('editor');
  const input = find<HTMLInputElement>('input');
  const cells = find('cells');
  const windowEl = find('window');
  const prev = find<HTMLButtonElement>('prev');
  const next = find<HTMLButtonElement>('next');
  const track = find('track');
  const fill = find('fill');
  const status = find('status');
  const undo = find<HTMLButtonElement>('undo');
  let capacity = 9;
  let start: number | undefined;

  function render() {
    const progress = history.current();
    const grid = gridWindow(progress, scale.total, capacity, start);
    value.textContent = formatProgress(progress, scale);
    const partial = progress - Math.floor(progress);
    cells.replaceChildren(...grid.positions.map(n => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = String(n);
      button.dataset.position = String(n);
      const fraction = n <= progress ? 1 : n === Math.ceil(progress) ? partial : 0;
      button.style.setProperty('--fraction', (fraction * 100) + '%');
      button.classList.toggle('filled', fraction === 1);
      button.setAttribute('aria-label', '记录至 ' + n + ' ' + scale.unit);
      if (n === progress) button.setAttribute('aria-current', 'true');
      return button;
    }));
    prev.hidden = next.hidden = grid.full;
    prev.disabled = !grid.canPrev;
    next.disabled = !grid.canNext;
    track.hidden = grid.full || scale.total === null || scale.total <= 0;
    fill.style.width = (scale.total ? progress / scale.total * 100 : 0) + '%';
    undo.hidden = history.records.length === 0;
    windowEl.hidden = grid.positions.length === 0;
  }

  function record(position: number) {
    if (!history.record(position)) return;
    status.textContent = '已记录 ' + formatProgress(position, scale);
    start = undefined;
    render();
  }

  function browse(direction: number) {
    const grid = gridWindow(history.current(), scale.total, capacity, start);
    start = grid.start + direction * capacity;
    render();
  }

  function closeEditor() {
    editor.hidden = true;
    value.hidden = false;
    input.setCustomValidity('');
    value.focus();
  }

  cells.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-position]');
    if (!button) return;
    const n = Number(button.dataset.position);
    record(n);
    cells.querySelector<HTMLButtonElement>('[data-position="' + n + '"]')?.focus({ preventScroll: true });
  });
  prev.addEventListener('click', () => browse(-1));
  next.addEventListener('click', () => browse(1));
  value.addEventListener('click', () => {
    input.value = String(history.current());
    value.hidden = true;
    editor.hidden = false;
    input.focus();
    input.select();
  });
  editor.addEventListener('submit', event => {
    event.preventDefault();
    const position = parseProgress(input.value, scale);
    if (position === null) {
      input.setCustomValidity(scale.total === null ? '请输入非负数值' : '请输入 0 至 ' + scale.total + ' 之间的数值');
      input.reportValidity();
      return;
    }
    record(position);
    closeEditor();
  });
  input.addEventListener('input', () => input.setCustomValidity(''));
  input.addEventListener('keydown', event => { if (event.key === 'Escape') closeEditor(); });
  find('cancel').addEventListener('click', closeEditor);
  undo.addEventListener('click', () => {
    if (!history.undo()) return;
    status.textContent = '已撤销 · ' + formatProgress(history.current(), scale);
    start = undefined;
    render();
    value.focus({ preventScroll: true });
  });

  // 先判断能否完整放下；长范围预留两侧翻页控件。
  const resize = () => {
    const width = windowEl.clientWidth;
    if (!width) return;
    const maxFull = Math.max(1, Math.floor((width + 4) / 44));
    const nextCapacity = scale.total !== null && Math.floor(scale.total) <= maxFull
      ? maxFull : Math.max(1, Math.floor((width - 64 + 4) / 44));
    if (capacity !== nextCapacity) {
      capacity = nextCapacity;
      start = undefined;
      render();
    }
  };
  render();
  new ResizeObserver(resize).observe(windowEl);
}
