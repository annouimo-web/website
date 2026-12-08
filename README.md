# Website

Annouimo 网站的统一前端工程。公开页面静态生成，内容与独立业务服务按需接入。

- [实际预览](https://annouimo-web.github.io/website/) · [预览版本](https://annouimo-web.github.io/website/revision.txt)
- [网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md)
- [人与 AI 协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)
- 页面入口：[`src/pages/index.astro`](src/pages/index.astro)。

构建与预览由 AI 负责。当前开发分支 `dev/initial` 推送后由 [预览工作流](.github/workflows/preview.yml) 自动构建并发布 GitHub Pages。生产部署尚未配置。
