import { defineConfig } from 'astro/config';
import markdown from './src/shared/markdown/agents/config.mjs';

export default defineConfig({
  output: 'static',
  markdown,
  site: 'https://www.annouimo.com',
  ...(process.env.WEBSITE_PAGES_PREVIEW === '1' ? {
    site: 'https://annouimo-web.github.io',
    base: '/website',
  } : {}),
});
