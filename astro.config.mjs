import { defineConfig } from 'astro/config';
import markdown from './src/shared/markdown/agents/config.mjs';

// 正式公开站保持根路径；Pages 预览分别构建入口和真实公开站，再组合静态文件。
const entry = process.env.WEBSITE_PAGES_PREVIEW === 'entry';
const publicPreview = process.env.WEBSITE_PAGES_PREVIEW === '1';

export default defineConfig({
  output: 'static',
  markdown,
  site: 'https://www.annouimo.com',
  ...(entry ? {
    site: 'https://annouimo-web.github.io',
    base: '/website',
    srcDir: './src/preview',
    publicDir: './src/preview/public',
    outDir: './dist',
  } : publicPreview ? {
    site: 'https://annouimo-web.github.io',
    base: '/website/public',
    outDir: './dist/public',
  } : {}),
});
