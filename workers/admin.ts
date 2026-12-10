import { isAdmin, type AccessEnv } from './access.ts';
import { json, privateResponse, readJson } from './http.ts';
import { deployment } from './deployment.ts';

type RPC = Record<string, (...args: any[]) => Promise<unknown>>;
interface Env extends AccessEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  GALLERY_ADMIN: RPC;
  WEBSITE_DEPLOY_HOOK?: string;
}

// Route names and positional RPC arguments are controlled by this Worker.
const actions = {
  start: ['startExperience', 1], complete: ['completeExperience', 1],
  progress: ['recordProgress', 2], undo: ['undoProgress', 2],
  'home-add': ['addHome', 1], 'home-remove': ['removeHome', 1], 'home-reorder': ['reorderHome', 2],
  'collection-create': ['createCollection', 1], 'collection-update': ['updateCollection', 1],
  backup: ['backupNow', 0], preview: ['previewPlan', 1], confirm: ['confirmPlan', 2],
} as const;

async function handle(request: Request, env: Env) {
  if (!await isAdmin(request, env)) return json({ message: '需要具有管理权限的 Access 身份' }, 403);
  const { pathname, searchParams } = new URL(request.url);
  if (pathname !== '/api' && !pathname.startsWith('/api/')) {
    if (!['GET', 'HEAD'].includes(request.method)) return json({ message: '方法不允许' }, 405);
    return env.ASSETS.fetch(request);
  }
  if (pathname.startsWith('/api/deployment/')) return deployment(request, env);
  // Read routes are explicit and use only authenticated, page-specific RPCs.
  const reads = {
    overview: ['getOverview', false],
    home: ['getHomeView', false],
    work: ['getWorkView', true],
    library: ['getLibraryView', false],
    collections: ['listCollectionSummaries', false],
    collection: ['getCollectionView', true],
    history: ['listProgress', true],
  } as const;
  const read = pathname.match(/^\/api\/gallery\/([a-z-]+)$/)?.[1];
  if (read && Object.hasOwn(reads, read)) {
    if (request.method !== 'GET') return json({ message: '方法不允许' }, 405);
    const [method, needsId] = reads[read as keyof typeof reads];
    const id = searchParams.get('id');
    if (needsId && (!id || id.length > 1024)) return json({ message: '缺少有效标识' }, 400);
    try { return json(await env.GALLERY_ADMIN[method](...(needsId ? [id] : []))); }
    catch { return json({ message: '暂时无法读取管理数据' }, 503); }
  }
  const name = pathname.match(/^\/api\/gallery\/([a-z-]+)$/)?.[1];
  if (!name || !Object.hasOwn(actions, name)) return json({ message: '接口不存在' }, 404);
  if (request.method !== 'POST') return json({ message: '方法不允许' }, 405);

  if (request.headers.get('Origin') !== env.ADMIN_ORIGIN ||
      request.headers.get('X-Gallery-Request') !== '1' ||
      !/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') ?? '')) {
    return json({ message: '请求来源或格式不允许' }, 403);
  }

  let args: unknown[];
  const [method, arity] = actions[name as keyof typeof actions];
  try {
    const body = await readJson(request);
    if (!Array.isArray(body) || body.length !== arity) return json({ message: '参数数量错误' }, 400);
    args = body;
  } catch {
    return json({ message: '请求不是有效的 JSON，或超过大小限制' }, 400);
  }
  try {
    const result = await env.GALLERY_ADMIN[method](...args);
    const repo = result && typeof result === 'object' && 'backupRepository' in result ? result.backupRepository : null;
    const backupRepository = typeof repo === 'string' && /^[a-z0-9][a-z0-9-]*\/[a-z0-9_.-]+$/i.test(repo) ? repo : null;
    return json({ result: result ?? null, ...(name === 'backup' || name === 'confirm' ? { backupRepository } : {}) });
  } catch {
    if (name === 'confirm') return json({ result: { status: 'database-unconfirmed', message: '执行响应中断，请先核对当前数据。' } }, 503);
    return json({ message: name === 'backup' ? '无法确认备份结果，请重新核实。' : '操作失败，请刷新后检查当前数据。' }, 409);
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const response = await handle(request, env);
    const pathname = new URL(request.url).pathname;
    // Only successful, content-hashed static JS/CSS can be reused by this browser.
    // HTML, API data and auth errors remain no-store.
    const staticAsset = ['GET', 'HEAD'].includes(request.method) &&
      [200, 304].includes(response.status) &&
      /^\/_astro\/[^/]+\.[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(pathname);
    return privateResponse(response, staticAsset);
  },
};
