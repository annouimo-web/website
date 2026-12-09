import { GitHubError } from '@annouimo-web/reader';

// 用 localStorage 保存关注、隐藏的仓库、比较基准及最近阅读位置。
// 无法使用本地存储时仍可阅读；不把阅读设置混入 Core 的缓存。
export type Position = { repo: string; branch: string; commit: string; path: string };
type Preferences = { owners: string[]; hidden: string[]; archived: boolean; baselines: Record<string, string>; lastReading?: Position };
const key = 'annouimo.reader.preferences.v1';

// 待实现设计：首次使用不预设任何关注所有者，不预设仓库或阅读记录。
// 已保存的关注列表和阅读位置继续有效，不因新版默认值为空而删除用户的本地数据。
export function loadPreferences(): Preferences {
  const defaults = { owners: ['annouimo-web', 'annouimo'], hidden: [], archived: false, baselines: {} };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? '{}') }; }
  catch { return defaults; }
}

export function savePreferences(preferences: Preferences) {
  try { localStorage.setItem(key, JSON.stringify(preferences)); }
  catch {}
}

export function errorMessage(error: unknown) {
  if (error instanceof GitHubError && error.reset) {
    return 'GitHub 匿名请求已达限额 · ' + new Date(error.reset * 1000).toLocaleTimeString() + ' 后可重试';
  }
  return error instanceof Error ? error.message : String(error);
}
