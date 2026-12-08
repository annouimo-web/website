# Website

Annouimo 网站的统一前端工程。公开页面静态生成，内容与独立业务服务按需接入。

- [实际预览](https://annouimo-web.github.io/website/) · [预览版本](https://annouimo-web.github.io/website/revision.txt)
- [网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md)
- [人与 AI 协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)

当前阶段：恢复已有公共视觉设计，使用 [设计预览](src/design/Preview.astro)、[主题参数](src/design/theme.css) 与 [品牌标识](src/design/mark.svg) 共同审核。暂不设计正式首页或迁移完整产品功能。

当前预览分支 `dev/design-recovery` 推送后由 [预览工作流](.github/workflows/preview.yml) 构建发布。生产部署尚未配置。
