/** Gallery 前后台共用进度显示格式；不承担记录和校验逻辑。 */
export interface ProgressScale { unit: string; total: number | null; }

export function formatProgress(value: number, scale: ProgressScale) {
  if (scale.unit === '%' && scale.total === 100) return value + '%';
  return scale.total === null ? value + ' ' + scale.unit : value + ' / ' + scale.total + ' ' + scale.unit;
}
