import type { MarkdownInstance } from 'astro';
import { sitePath } from '../index';

// 文章分类与一级研究栏目独立；不规定原始内容仓库的未来组织形式。
export const categories = {
  blog: '随笔',
  society: '社会',
  about: '个人经历',
  research: '研究',
} as const;
export type Category = keyof typeof categories;
export const writing = { name: '写作', href: sitePath('writing/') };
export const categoryHref = (category: Category) => sitePath(`writing/${category}/`);

interface Frontmatter { title: string; date: string; category: Category; slug: string; description?: string; }
const examples = import.meta.glob<MarkdownInstance<Frontmatter>>('./agents/examples/*.md', { eager: true });
export const preview = process.env.WEBSITE_PAGES_PREVIEW === '1' || import.meta.env.DEV;

// 临时演示数据仅进入预览构建；真实写作导入尚待讨论。
export const articles = (preview ? Object.values(examples) : []).map(article => ({
  ...article,
  ...article.frontmatter,
  href: sitePath(`writing/${article.frontmatter.category}/${article.frontmatter.slug}/`),
})).sort((a, b) => b.date.localeCompare(a.date));
export type ArticleEntry = typeof articles[number];
