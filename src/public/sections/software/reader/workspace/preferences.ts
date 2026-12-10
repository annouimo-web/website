import { GitHubError } from '@annouimo-web/reader';

// 用 localStorage 保存关注、隐藏的仓库、比较基准及最近阅读位置。
// 无法使用本地存储时仍可阅读；不把阅读设置混入 Core 的缓存。
export type Position = { repo: string; branch: string; commit: string; path: string };
type Preferences = { owners: string[]; hidden: string[]; archived: boolean; baselines: Record<string, string>; lastReading?: Position };
const key = 'annouimo.reader.preferences.v1';

// 默认关注列表为空，已保存的关注和阅读记录照常保留。
export function loadPreferences(): Preferences {
  const defaults = { owners: [] as string[], hidden: [], archived: false, baselines: {} };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? '{}') }; }
  catch { return defaults; }
}

export function savePreferences(preferences: Preferences) {
  try { localStorage.setItem(key, JSON.stringify(preferences)); }
  catch {}
}

export function errorMessage(error: unknown) {
  if (error instanceof GitHubError) {
    if(error.status===401)return 'GitHub Token 无效或已过期，请在设置中更换或移除。';
    if(error.limited)return 'GitHub 请求已达限额'+(error.reset?' · '+new Date(error.reset*1000).toLocaleTimeString()+' 后可重试':'')+'。可在设置中查看额度或配置 Token。';
  }
  return error instanceof Error ? error.message : String(error);
}
