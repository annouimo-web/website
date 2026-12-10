import type { ProgressScale } from '../progress.ts';

export const galleryPreview = import.meta.env.PUBLIC_GALLERY_PREVIEW === 'true' || import.meta.env.DEV;

export interface WorkType { id: string; name: string }
export interface Work { id: string; title: string; typeId: string; creator: string | null; releaseYear: number | null; progressScale: ProgressScale | null }
export interface Experience { id: string; workId: string; startedAt: string | null; completed: boolean; completedAt: string | null }
export interface ProgressRecord { id: string; experienceId: string; occurredAt: string | null; progress: number }
export interface Collection { id: string; name: string; content: string; archived: boolean }
export interface Overview {
  workTypes: WorkType[];
  works: Work[];
  experiences: Experience[];
  progressRecords: ProgressRecord[];
  home: { workIds: string[] };
  collections: Collection[];
}
export interface Catalog {
  types: WorkType[];
  works: {
    id: string; title: string; typeId: string;
    creator?: string | null; releaseYear?: number | null;
    progress: { value: number; scale: ProgressScale } | null;
    completed: boolean; previouslyCompleted: boolean;
  }[];
}

async function request<T>(action: string, init?: RequestInit): Promise<T> {
  if (import.meta.env.PUBLIC_GALLERY_PREVIEW === 'true' || import.meta.env.DEV) throw new Error('模拟预览无法调用真实服务。');
  const response = await fetch('/api/gallery/' + action, { ...init, credentials: 'same-origin', redirect: 'error' });
  const data = await response.json().catch(() => null);
  if (!response.ok && !(action === 'confirm' && data?.result?.status === 'database-unconfirmed')) {
    throw new Error(data?.message || '服务暂时不可用，请检查连接及管理权限。');
  }
  if (data === null) throw new Error('服务返回了无效响应。');
  return data as T;
}
export interface ActionResult<T> { result: T; backupRepository?: string | null }
export const readCatalog = async () => galleryPreview ? (await import('../../../public/sections/gallery/agents/preview-data')).getPreviewCatalog() : request<Catalog>('catalog');
export const readOverview = () => request<Overview>('overview');
export const readHome = () => request<Overview>('home');
export const readWork = (id: string) => request<Overview>('work?id=' + encodeURIComponent(id));
export const readLibrary = () => request<Overview>('library');
export const readCollection = (id: string) => request<Overview>('collection?id=' + encodeURIComponent(id));
export const readCollections = async () => {
  if(galleryPreview){const {browserDemoStore}=await import('./demo-store');return browserDemoStore().collections().map(({content,...item})=>item);}
  return request<Omit<Collection,'content'>[]>('collections');
};
export async function saveCollection(value:Omit<Collection,'id'> & {id?:string}):Promise<Collection>{
  if(galleryPreview){const {browserDemoStore}=await import('./demo-store');return browserDemoStore().saveCollection(value);}
  const {result}=await change<Collection>(value.id?'collection-update':'collection-create',value);
  return result;
}
export const readHistory = (id: string) => request<ProgressRecord[]>('history?id=' + encodeURIComponent(id));
export const change = <T = unknown>(action: string, ...args: unknown[]) => request<ActionResult<T>>(action, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Gallery-Request': '1' },
  body: JSON.stringify(args),
});
