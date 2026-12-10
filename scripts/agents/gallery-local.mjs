import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { convertV4MiniflareOptions, Miniflare, Response as LocalResponse } from 'miniflare';

const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml',
  '.json':'application/json', '.woff2':'font/woff2', '.xml':'application/xml' };

function assets(directory) {
  const root = resolve(directory);
  return async request => {
    const url = new URL(request.url);
    const path = resolve(root, '.' + decodeURIComponent(url.pathname) + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (!path.startsWith(root + sep)) return new LocalResponse(null, { status: 404 });
    try {
      return new LocalResponse(request.method === 'HEAD' ? null : await readFile(path), {
        headers: { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream' },
      });
    } catch { return new LocalResponse(null, { status: 404 }); }
  };
}

async function listen() {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { server, origin: 'http://127.0.0.1:' + server.address().port };
}
function bridge(server, origin, worker, auth) {
  server.on('request', async (request, response) => {
    try {
      const headers = new Headers(request.headers);
      if (auth) headers.set('Cf-Access-Jwt-Assertion', auth);
      for (const name of ['connection', 'transfer-encoding', 'content-length', 'host']) headers.delete(name);
      const input = [];
      for await (const data of request) input.push(data);
      const upstream = await worker.fetch(origin + request.url, {
        method: request.method, headers,
        ...(['GET', 'HEAD'].includes(request.method) ? {} : { body: Buffer.concat(input) }),
      });
      const outputHeaders = Object.fromEntries(upstream.headers);
      delete outputHeaders['content-encoding'];
      delete outputHeaders['content-length'];
      response.writeHead(upstream.status, outputHeaders);
      response.end(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      response.writeHead(502);
      response.end('Local Worker transport failed');
    }
  });
}

export async function localGallery({ browserDemo = false } = {}) {
  const gallery = resolve(process.env.GALLERY_DIR || '../gallery');
  const load = path => import(pathToFileURL(resolve(gallery, path)).href);
  const [{ migrateLocal }, { restoreEmptyDatabase }, { GitHubFixture }] = await Promise.all([
    load('src/storage/agents/local-schema.ts'), load('src/backup/index.ts'), load('src/integration/backup-fixture.ts'),
  ]);
  const github = new GitHubFixture();
  const issuer = 'https://integration.cloudflareaccess.com';
  const audience = 'local-gallery-test';
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk = { ...await exportJWK(publicKey), kid:'fixture', alg:'RS256', use:'sig' };
  const sign = ({ email = 'editor@example.test', aud = audience, iss = issuer, exp = '5m', iat = Math.floor(Date.now() / 1000) } = {}) =>
    new SignJWT({ email }).setProtectedHeader({ alg:'RS256', kid:'fixture' }).setIssuer(iss)
      .setAudience(aud).setSubject('test-editor').setIssuedAt(iat).setExpirationTime(exp).sign(privateKey);
  const token = await sign();
  const pub = await listen(), admin = await listen();
  const compatibilityDate = '2026-12-09';
  const mf = new Miniflare(convertV4MiniflareOptions({ workers: [
    { name:'public', modules:true, compatibilityDate, scriptPath:'.wrangler/public/public.js',
      serviceBindings:{ ASSETS:assets('dist/public'), GALLERY:{ name:'gallery', entrypoint:'GalleryPublic' } } },
    { name:'admin', modules:true, compatibilityDate, compatibilityFlags:['global_fetch_strictly_public'], scriptPath:'.wrangler/admin/admin.js',
      bindings:{ ADMIN_ORIGIN:admin.origin, ACCESS_ISSUER:issuer, ACCESS_AUDIENCE:audience,
        ACCESS_EMAILS:'editor@example.test' },
      serviceBindings:{ ASSETS:assets('dist/admin'), GALLERY_ADMIN:{ name:'gallery', entrypoint:'LocalAdmin' } },
      outboundService: async request => request.url === issuer + '/cdn-cgi/access/certs'
        ? LocalResponse.json({ keys:[jwk] }) : new LocalResponse(null,{ status:404 }) },
    { name:'gallery', compatibilityDate,
      modules:[
        { type:'ESModule', path:'local-gallery.js', contents:`
          import worker, { GalleryPublic, GalleryAdmin } from './gallery.js';
          export { GalleryPublic };
          export default worker;
          export class LocalAdmin extends GalleryAdmin {
            async confirmPlan(plan, confirmation) {
              const result = await super.confirmPlan(plan, confirmation);
              if (plan.description === '模拟传输中断' && result.status === 'applied') throw new Error('test lost RPC response');
              return result;
            }
          }
        ` },
        { type:'ESModule', path:'gallery.js', contents: await readFile(resolve(gallery, '.wrangler/build/worker.js'), 'utf8') },
      ],
      d1Databases:{ DB:'00000000-0000-4000-8000-000000000001' },
      bindings:{ BACKUP_REPOSITORY:'example/private-gallery', BACKUP_BRANCH:'snapshots/dev',
        BACKUP_TOKEN:'test-secret', REVIEW_SECRET:'test-secret-at-least-thirty-two-bytes' },
      outboundService: async request => {
        const response = await github.fetch(request.url, { method:request.method, headers:Array.from(request.headers),
          redirect:'manual', body:request.method === 'POST' ? await request.text() : undefined });
        return new LocalResponse(await response.text(), { status:response.status, headers:Array.from(response.headers) });
      },
    },
  ] }));
  async function close() {
    await Promise.all([pub, admin].map(({ server }) => new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    })));
    await mf.dispose();
  }
  try {
    const db = await mf.getD1Database('DB', 'gallery');
    await migrateLocal(db);
    const work = (id, title) => ({ id, title, typeId:'book', creator:null, releaseYear:null, progressScale:{ unit:'章', total:25 } });
    await restoreEmptyDatabase(db, {
      formatVersion:1, workTypes:[{ id:'book',name:'图书' },{ id:'film',name:'电影' }],
      works:[work('legacy-a','合成作品甲'), work('legacy-private','仅收录的合成作品'), work('legacy-new','首次接触的合成作品')],
      experiences:[{ id:'legacy-history',workId:'legacy-a',startedAt:null,completed:true,completedAt:null }],
      progressRecords:[], home:{ workIds:['legacy-private','legacy-a'] },
      collections:[{ id:'legacy-list', name:'内部合成清单', content:'**{{work:legacy-a}}**', archived:false }],
    });
    const [publicWorker, adminWorker] = await Promise.all([mf.getWorker('public'), mf.getWorker('admin')]);
    bridge(pub.server, pub.origin, publicWorker);
    bridge(admin.server, admin.origin, adminWorker, browserDemo ? token : null);
    return { publicOrigin:pub.origin, adminOrigin:admin.origin, adminWorker, db, github, token, sign, close };
  } catch (error) {
    await close();
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const local = await localGallery({ browserDemo:true });
  console.log('公开目录 ' + local.publicOrigin + '/gallery/');
  console.log('隔离管理端 ' + local.adminOrigin + '/gallery/');
  console.log('仅监听回环地址，自动注入临时模拟 Access 身份。');
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => local.close());
}
