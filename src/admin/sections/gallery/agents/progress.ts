export interface ProgressScale {
  unit: string;
  total: number | null;
}

export interface ProgressRecord {
  progress: number;
  occurredAt: string;
}

/** 预览中的最小记录历史；正式读写由 Gallery API 承担。 */
export function createProgressHistory(initial: number, scale: ProgressScale) {
  const records: ProgressRecord[] = [];
  const current = () => records.at(-1)?.progress ?? initial;
  return {
    current,
    records,
    record(value: number) {
      if (!validProgress(value, scale) || value === current()) return false;
      records.push({ progress: value, occurredAt: new Date().toISOString() });
      return true;
    },
    undo() { return records.pop(); },
  };
}

export function validProgress(value: number, scale: ProgressScale) {
  return Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER
    && (scale.total === null || value <= scale.total);
}

export function parseProgress(text: string, scale: ProgressScale) {
  const clean = text.trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(clean)) return null;
  const value = Number(clean);
  return validProgress(value, scale) ? value : null;
}

/** 容量由页面宽度提供，短范围完整展示，长范围围绕当前位置。 */
export function gridWindow(value: number, total: number | null, capacity: number, requestedStart?: number) {
  const last = total === null ? Number.MAX_SAFE_INTEGER : Math.floor(total);
  const count = Math.min(last, Math.max(1, capacity));
  const full = total !== null && last <= capacity;
  const maxStart = Math.max(1, last - count + 1);
  const preferred = Math.floor(value) - Math.floor(count / 3);
  const start = full ? 1 : Math.min(maxStart, Math.max(1, requestedStart ?? preferred));
  const positions = Array.from({ length: count }, (_, i) => start + i);
  return { start, positions, full, canPrev: start > 1, canNext: start < maxStart };
}

export function formatProgress(value: number, scale: ProgressScale) {
  if (scale.unit === '%' && scale.total === 100) return value + '%';
  return scale.total === null ? value + ' ' + scale.unit : value + ' / ' + scale.total + ' ' + scale.unit;
}

/** 记录时保留当前窗口；只有越出范围或接近仍可继续浏览的边缘才重新定位。 */
export function windowAfterRecord(value: number, total: number | null, capacity: number, start: number) {
  const grid = gridWindow(value, total, capacity, start);
  if (grid.full || !grid.positions.length) return grid.start;
  const end = grid.positions.at(-1)!;
  const position = Math.ceil(value);
  const nearLeft = grid.canPrev && position <= grid.start;
  const nearRight = grid.canNext && position >= end - 1;
  if (position < grid.start || position > end || nearLeft || nearRight) {
    return gridWindow(value, total, capacity).start;
  }
  return grid.start;
}
