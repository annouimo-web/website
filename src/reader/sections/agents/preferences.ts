import { GitHubError } from '@annouimo-web/reader';

export type Position = { repo: string; branch: string; commit: string; path: string };
type Preferences = { owners: string[]; hidden: string[]; archived: boolean; baselines: Record<string, string>; lastReading?: Position };
const key = 'annouimo.reader.preferences.v1';

export function loadPreferences(): Preferences {
  const defaults = { owners: ['annouimo-web', 'annouimo'], hidden: [], archived: false, baselines: {} };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? '{}') }; }
  catch { return defaults; }
}

export function savePreferences(preferences: Preferences) {
  try { localStorage.setItem(key, JSON.stringify(preferences)); }
  catch { /* Reading remains available when persistent settings are disabled. */ }
}

export function errorMessage(error: unknown) {
  if (error instanceof GitHubError && error.reset) {
    return 'GitHub 匿名请求已达限额 · ' + new Date(error.reset * 1000).toLocaleTimeString() + ' 后可重试';
  }
  return error instanceof Error ? error.message : String(error);
}
