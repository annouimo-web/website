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

interface Frontmatter {
  title: string; subtitle?: string; date: string; lastmod?: string;
  category: Category; slug: string; description?: string; summary?: string;
}
const sources = import.meta.glob<MarkdownInstance<Frontmatter>>('./agents/generated/*/*.md', { eager: true });

export const articles = Object.values(sources).map(article => ({
  ...article,
  ...article.frontmatter,
  title: article.frontmatter.subtitle
    ? `${article.frontmatter.title}：${article.frontmatter.subtitle}`
    : article.frontmatter.title,
  href: sitePath(`writing/${article.frontmatter.category}/${article.frontmatter.slug}/`),
})).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
export type ArticleEntry = typeof articles[number];
