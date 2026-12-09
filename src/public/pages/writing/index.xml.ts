import type { APIRoute } from 'astro';
import { articles, categories, writing } from '../../sections/writing/index';

const xml = (text: string) => text.replace(/[<>&"']/g, char =>
  ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char]!);

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error('RSS requires a configured site URL');
  const absolute = (path: string) => new URL(path, site).href;
  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Annouimo · 写作</title>
    <link>${xml(absolute(writing.href))}</link>
    <description>Annouimo 的文章</description>
    <language>zh-CN</language>
    <atom:link href="${xml(absolute(writing.href + 'index.xml'))}" rel="self" type="application/rss+xml"/>
    ${articles.map(article => `<item>
      <title>${xml(article.title)}</title>
      <link>${xml(absolute(article.href))}</link>
      <guid isPermaLink="true">${xml(absolute(article.href))}</guid>
      <pubDate>${new Date(article.date).toUTCString()}</pubDate>
      <category>${xml(categories[article.category])}</category>
      ${article.description || article.summary ? `<description>${xml(article.description || article.summary || '')}</description>` : ''}
    </item>`).join('\n')}
  </channel>
</rss>`;
  return new Response(feed, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
