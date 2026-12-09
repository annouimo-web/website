import { json } from './http.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  GALLERY: { getCatalog(): Promise<unknown> };
}
export default {
  async fetch(request: Request, env: Env) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/api' && !pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (pathname !== '/api/gallery/catalog') return json({ message: '接口不存在' }, 404);
    if (request.method !== 'GET') return json({ message: '方法不允许' }, 405);
    try { return json(await env.GALLERY.getCatalog()); }
    catch { return json({ message: '暂时无法读取陈列室' }, 503); }
  },
};
