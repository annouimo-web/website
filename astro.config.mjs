import { defineConfig } from 'astro/config';
import createMarkdownConfig from './src/shared/markdown/agents/config.mjs';
import remarkWorkReference from './src/admin/sections/gallery/agents/remark-work-reference.mjs';

// public 承载所有公开页面及软件，包括 Reader；admin 负责授权访问的管理功能。
// preview 只生成开发预览入口与设计示例，不作为正式站点发布。
const target = process.env.WEBSITE_TARGET || 'public';
const isPreview = process.env.WEBSITE_PAGES_PREVIEW === '1';
if (!['public', 'admin', 'preview'].includes(target)) throw new Error('Unknown build target: ' + target);
if (target === 'preview' && !isPreview) throw new Error('Preview entry cannot be built for production');

const previewBase = target === 'preview' ? '/website' : '/website/' + target;
const output = isPreview
  ? (target === 'preview' ? './dist/preview' : './dist/preview/' + target)
  : './dist/' + target;

export default defineConfig({
  output: 'static',
  vite: {
    define: { 'import.meta.env.PUBLIC_GALLERY_PREVIEW': JSON.stringify(String(isPreview)) },
    plugins: isPreview ? [] : [{
      name: 'gallery-exclude-preview-fixtures',
      apply: 'build',
      enforce: 'pre',
      resolveId(source, importer) {
        if (importer?.includes('/gallery/') &&
            /(?:^|\/)(?:demo-store|detail-mock|stored-progress|maintenance-mock|preview-data)(?:\.ts)?$/.test(source)) {
          return '\0gallery-fixture-disabled';
        }
      },
      load(id) {
        if (id !== '\0gallery-fixture-disabled') return;
        return `function disabled() { throw new Error('Gallery preview is disabled'); }
          export { disabled as browserDemoStore, disabled as readDemoWorks, disabled as saveDemoWork,
            disabled as mockLibrary, disabled as mockHome, disabled as mockDetail,
            disabled as storedProgressHistory, disabled as getPreviewWorks, disabled as example,
            disabled as previewMock, disabled as confirmMock, disabled as backupMock };
          export const DEMO_KEY = '';`;
      },
    }],
  },
  // 作品引用只在管理端构建时启用，不改变公开文章语义。
  markdown: createMarkdownConfig({
    remarkPlugins: target === 'admin' ? [remarkWorkReference] : [],
  }),
  srcDir: './src/' + target,
  publicDir: './src/' + target + '/assets',
  outDir: output,
  site: isPreview ? 'https://annouimo-web.github.io'
    : target === 'admin' ? 'https://admin.annouimo.com' : 'https://www.annouimo.com',
  ...(isPreview ? { base: previewBase } : {}),
});
