import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface AccessEnv {
  ADMIN_ORIGIN: string;
  ACCESS_ISSUER: string;
  ACCESS_AUDIENCE: string;
  ACCESS_EMAILS: string;
}

const keysets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

export async function isAdmin(request: Request, env: AccessEnv) {
  const url = new URL(request.url);
  if (url.origin !== env.ADMIN_ORIGIN || url.hostname.endsWith('.workers.dev') || url.hostname.endsWith('.pages.dev') ||
      (url.protocol !== 'https:' && url.hostname !== '127.0.0.1')) return false;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || !env.ACCESS_AUDIENCE || !env.ACCESS_EMAILS) return false;
  try {
    const issuer = new URL(env.ACCESS_ISSUER);
    if (issuer.origin !== env.ACCESS_ISSUER || issuer.protocol !== 'https:' ||
        !issuer.hostname.endsWith('.cloudflareaccess.com')) return false;
    let keys = keysets.get(issuer.origin);
    if (!keys) {
      keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));
      keysets.set(issuer.origin, keys);
    }
    const { payload } = await jwtVerify(token, keys, {
      issuer: issuer.origin,
      audience: env.ACCESS_AUDIENCE,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'iat', 'sub', 'email'],
      // Access controls session duration; JWT expiry is still enforced.
    });
    const allowed = env.ACCESS_EMAILS.split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
    return typeof payload.email === 'string' && payload.sub !== '' && allowed.includes(payload.email.toLowerCase());
  } catch {
    return false;
  }
}
