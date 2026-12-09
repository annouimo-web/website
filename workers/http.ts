export function json(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

export function privateResponse(response: Response, staticAsset = false) {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', staticAsset ? 'private, max-age=31536000, immutable' : 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(response.body, { status: response.status, headers });
}

export async function readJson(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('缺少请求正文');
  let length = 0;
  let text = '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 1024 * 1024) {
      await reader.cancel();
      throw new Error('请求正文超过 1 MiB');
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}
