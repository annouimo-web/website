import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  ...(process.env.WEBSITE_PAGES_PREVIEW === '1' ? {
    site: 'https://annouimo-web.github.io',
    base: '/website',
  } : {}),
});
