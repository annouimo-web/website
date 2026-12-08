# Website

Annouimo 网站的统一前端工程。公开页面以静态生成为主，内容与独立业务服务按需接入。

- [网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md)
- [人与 AI 协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)
- 当前页面入口：[`src/pages/index.astro`](src/pages/index.astro)。

目前仅为 Astro 静态工程骨架，尚未确定产品布局或发布配置。

构建（由 AI 执行）：Node.js 24+，`npm install`，`npm run build`，静态产物位于 `dist/`。
