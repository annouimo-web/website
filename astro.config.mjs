import { defineConfig } from 'astro/config';
import createMarkdownConfig from './src/shared/markdown/agents/config.mjs';
import remarkWorkReference from './src/admin/sections/gallery/agents/remark-work-reference.mjs';

// 四个源码目标：公开站、管理端、Reader 与预览入口。
const target = process.env.WEBSITE_TARGET || 'public';
const isPreview = process.env.WEBSITE_PAGES_PREVIEW === '1';
if (!['public', 'admin', 'reader', 'preview'].includes(target)) throw new Error('Unknown build target: ' + target);
if (target === 'preview' && !isPreview) throw new Error('Preview entry cannot be built for production');

const previewBase = target === 'preview' ? '/website' : '/website/' + target;
const output = isPreview
  ? (target === 'preview' ? './dist/preview' : './dist/preview/' + target)
  : './dist/' + target;

export default defineConfig({
  output: 'static',
  // 作品引用只在管理端构建时启用，不改变公开文章语义。
  markdown: createMarkdownConfig({
    remarkPlugins: target === 'admin' ? [remarkWorkReference] : [],
  }),
  srcDir: './src/' + target,
  publicDir: './src/' + target + '/assets',
  outDir: output,
  site: isPreview ? 'https://annouimo-web.github.io'
    : target === 'reader' ? undefined : target === 'admin' ? 'https://admin.annouimo.com' : 'https://www.annouimo.com',
  ...(isPreview ? { base: previewBase } : {}),
});
