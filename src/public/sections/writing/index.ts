import type { MarkdownInstance } from 'astro';
import { sitePath } from '../index';

import categoryData from './generated/categories.json';

export type Category = string;
export const categories = categoryData;
export const categoryName = (slug: Category) => categories.find(category => category.slug === slug)?.name ?? slug;
export const writing = { name: '写作', href: sitePath('writing/') };
export const categoryHref = (category: Category) => sitePath(`writing/${category}/`);

interface Frontmatter {
  title: string; date: string;
  category: Category; slug: string; source: 'writing' | 'notes';
}
const sources = import.meta.glob<MarkdownInstance<Frontmatter>>('./generated/*/*.md', { eager: true });

export const articles = Object.values(sources).map(article => ({
  ...article,
  ...article.frontmatter,
  href: sitePath(`writing/${article.frontmatter.category}/${article.frontmatter.slug}/`),
})).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
export type ArticleEntry = typeof articles[number];
