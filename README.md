# Website

Annouimo 网站的统一前端工程。公开页面静态生成，内容与独立业务服务按需接入。

- [主页预览](https://annouimo-web.github.io/website/) · [公共视觉设计预览](https://annouimo-web.github.io/website/design/) · [预览版本](https://annouimo-web.github.io/website/revision.txt)
- [网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md)
- [人与 AI 协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)

当前阶段：[写作归档预览](https://annouimo-web.github.io/website/writing/) 与公共页面结构。写作首页即完整归档，按年份组织，分类独立入口；正文采用共享阅读布局。暂用明确标注的预览示例，正式内容导入及 RSS、发布机制待议。

公共视觉与 Markdown 渲染基础已合入 main；[共享页面框架](src/shared/design/Page.astro)、[阅读布局](src/shared/design/Article.astro)、[主题参数](src/shared/design/theme.css)、[品牌标识](src/shared/design/mark.svg)、[设计预览](src/shared/design/Preview.astro) 继续作为审核入口。主页及目录结构已合入 main；软件、研究、陈列室仍为临时占位。讲义不设一级入口，内容去留待议。

阶段预览由 [预览工作流](.github/workflows/preview.yml) 构建发布，进入新阶段时切换预览分支。生产部署尚未配置。
