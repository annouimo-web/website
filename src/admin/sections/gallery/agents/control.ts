import { createProgressHistory, formatProgress, gridWindow, parseProgress, windowAfterRecord, type ProgressScale } from './progress';
import { updateProgressBar } from './progress-bar';
import { galleryPreview } from '../../../../shared/gallery/agents/api';
import { remoteProgressHistory } from './remote-progress';
import { slideWindow } from './motion';

export async function mountProgressControl(root: HTMLElement) {
  if (root.dataset.mounted) return;
  root.dataset.mounted = 'true';
  const find = <T extends HTMLElement>(name: string) => root.querySelector<T>('[data-' + name + ']')!;
  const scale: ProgressScale = JSON.parse(root.dataset.scale!);
  const history = root.dataset.experienceId
    ? galleryPreview
      ? (await import('./stored-progress')).storedProgressHistory(root.dataset.workId!, root.dataset.experienceStart!)
      : remoteProgressHistory(root.dataset.experienceId, JSON.parse(root.dataset.progressRecords!))
    : createProgressHistory(Number(root.dataset.initial), scale);
  let busy = false;
  const value = find<HTMLButtonElement>('value');
  const number = find('number');
  const numberArea = find('number-area');
  const editor = find<HTMLFormElement>('editor');
  const input = find<HTMLInputElement>('input');
  const cells = find('cells');
  const viewport = find('viewport');
  const motion = find('motion');
  const windowEl = find('window');
  const prev = find<HTMLButtonElement>('prev');
  const next = find<HTMLButtonElement>('next');
  const track = find('track');
  const status = find('status');
  const undo = find<HTMLButtonElement>('undo');
  let capacity = 9;
  let start: number | undefined;
  let cellWidth = 44;
  let positions: number[] = [];
  let stopMotion = () => {};
  let feedbackTimer: ReturnType<typeof setTimeout> | undefined;

  // 数字列预留常用精度所需空间；仅超长输入才扩展，不随编辑态切换跳动。
  function sizeNumber(draft = '') {
    const length = Math.max(6, String(history.current()).length + 1, draft.length + 1);
    numberArea.style.setProperty('--number-text-width', length + 'ch');
  }

  function feedback(message: string) {
    clearTimeout(feedbackTimer);
    status.textContent = message;
    feedbackTimer = setTimeout(() => { status.textContent = ''; }, 2500);
  }

  function cell(n: number, button = document.createElement('button')) {
    const progress = history.current();
    const fraction = Math.max(0, Math.min(1, progress - n + 1));
    const exact = n === progress;
    const partial = fraction > 0 && fraction < 1;
    button.type = 'button';
    button.textContent = String(n);
    button.dataset.position = String(n);
    button.dataset.state = exact ? 'current' : partial ? 'partial' : fraction === 1 ? 'done' : 'empty';
    button.style.setProperty('--fraction', (fraction * 100) + '%');
    button.setAttribute('aria-label', (exact || partial ? '当前位置 ' + formatProgress(progress, scale) + '；' : '') + '记录至 ' + n + ' ' + scale.unit);
    if (exact || partial) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
    return button;
  }

  function render(animate = false) {
    const progress = history.current();
    const grid = gridWindow(progress, scale.total, capacity, start);
    const old = positions;
    const changed = old.length !== grid.positions.length || old[0] !== grid.positions[0];
    const focused = document.activeElement instanceof HTMLElement && cells.contains(document.activeElement)
      ? document.activeElement.dataset.position : undefined;
    stopMotion();
    number.textContent = String(progress);
    sizeNumber(editor.hidden ? '' : input.value);
    start = grid.start;
    positions = grid.positions;
    viewport.style.width = Math.max(0, positions.length * (cellWidth + 4) - 4) + 'px';
    if (changed) cells.replaceChildren(...positions.map(n => cell(n)));
    else Array.from(cells.children).forEach((button, i) => cell(positions[i], button as HTMLButtonElement));
    prev.hidden = next.hidden = grid.full;
    prev.disabled = !grid.canPrev;
    next.disabled = !grid.canNext;
    updateProgressBar(track, progress, scale.total, grid.full);
    undo.hidden = history.records.length === 0;
    windowEl.hidden = !positions.length;

    if (changed && focused) {
      const replacement = cells.querySelector<HTMLButtonElement>('[data-position="' + focused + '"]');
      (replacement ?? value).focus({ preventScroll: true });
    }
    if (changed && animate && old.length === positions.length) {
      stopMotion = slideWindow(cells, motion, old, positions, cellWidth + 4, n => cell(n));
    }
  }

  function updatePosition(position: number) {
    start = windowAfterRecord(position, scale.total, capacity, start ?? 1);
    render(true);
  }

  async function record(position: number) {
    if (busy) return;
    busy = true;
    try {
      if (!await history.record(position)) return;
      feedback('已记录');
      updatePosition(position);
    } catch(error) { feedback((error as Error).message); }
    finally { busy = false; }
  }

  function browse(direction: number) {
    const grid = gridWindow(history.current(), scale.total, capacity, start);
    start = grid.start + direction * capacity;
    render(true);
    if (direction < 0 && prev.disabled && document.activeElement === prev) next.focus({ preventScroll: true });
    if (direction > 0 && next.disabled && document.activeElement === next) prev.focus({ preventScroll: true });
  }

  function closeEditor(restoreFocus = false) {
    if (editor.hidden) return;
    editor.hidden = true;
    value.hidden = false;
    input.setCustomValidity('');
    sizeNumber();
    if (restoreFocus) value.focus({ preventScroll: true });
  }

  cells.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-position]');
    if (button) record(Number(button.dataset.position));
  });
  prev.addEventListener('click', () => browse(-1));
  next.addEventListener('click', () => browse(1));
  value.addEventListener('click', () => {
    input.value = String(history.current());
    sizeNumber(input.value);
    value.hidden = true;
    editor.hidden = false;
    input.focus({ preventScroll: true });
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
    closeEditor(true);
    record(position);
  });
  input.addEventListener('input', () => {
    input.setCustomValidity('');
    sizeNumber(input.value);
  });
  editor.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); closeEditor(true); }
  });
  // 离开编辑区只取消未提交的草稿，不隐式写入记录。
  document.addEventListener('pointerdown', event => {
    if (!editor.hidden && !editor.contains(event.target as Node)) closeEditor();
  });
  editor.addEventListener('focusout', event => {
    if (event.relatedTarget && !editor.contains(event.relatedTarget as Node)) closeEditor();
  });
  undo.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    try {
      if (!await history.undo()) return;
      feedback('已撤销');
      updatePosition(history.current());
      if (undo.hidden) value.focus({ preventScroll: true });
    } catch(error) { feedback((error as Error).message); }
    finally { busy = false; }
  });

  // 以共享控件的 44px 点击尺寸为基准；短范围完整显示，长范围预留两侧箭头。
  const resize = () => {
    const width = windowEl.clientWidth;
    if (!width) return;
    const digits = String(Math.ceil(scale.total ?? Math.min(Number.MAX_SAFE_INTEGER, history.current() + 100))).length;
    const nextWidth = Math.max(44, 8 * digits + 12);
    const maxFull = Math.max(1, Math.floor((width + 4) / (nextWidth + 4)));
    const nextCapacity = scale.total !== null && Math.floor(scale.total) <= maxFull
      ? maxFull : Math.max(1, Math.floor((width - 96 + 4) / (nextWidth + 4)));
    if (capacity !== nextCapacity || cellWidth !== nextWidth) {
      capacity = nextCapacity;
      cellWidth = nextWidth;
      windowEl.style.setProperty('--cell-width', cellWidth + 'px');
      start = undefined;
      render();
    }
  };
  render();
  new ResizeObserver(resize).observe(windowEl);
}
