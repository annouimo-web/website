function siteGalleryPreview() { return import.meta.env.BASE_URL.replace(/\/$/, '') + '/gallery/'; }

// 主页一级分类。按实际内容演进，不预先规定各栏目的内部结构。
export const sections = [
  { slug: 'writing', name: '写作', description: '思考与表达' },
  { slug: 'software', name: '软件', description: '开发与创造' },
  { slug: 'research', name: '研究', description: '探索与理解' },
  { slug: 'gallery', name: '陈列室', description: '阅读与观看', externalHref: process.env.WEBSITE_PAGES_PREVIEW === '1' || import.meta.env.DEV ? siteGalleryPreview() : 'https://gallery.annouimo.com/' },
] as const;

export const sitePath = (path = '') =>
  `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
