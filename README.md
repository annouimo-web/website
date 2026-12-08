# Website

Annouimo 网站的统一前端工程。公开页面静态生成，内容与独立业务服务按需接入。

- [主页预览](https://annouimo-web.github.io/website/) · [公共视觉设计预览](https://annouimo-web.github.io/website/design/) · [预览版本](https://annouimo-web.github.io/website/revision.txt)
- [网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md)
- [人与 AI 协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)

当前阶段：简洁主页（[真实页面](src/sections/home/Home.astro)、[一级栏目](src/sections/index.ts)）。初步分类为写作、软件、研究、陈列室，各栏目内部结构尚待讨论；讲义不设一级入口，内容去留待议。主页不保留题词、精选项目和动态列表。

公共视觉与 Markdown 渲染基础已合入 main；[主题参数](src/shared/design/theme.css)、[品牌标识](src/shared/design/mark.svg)、[设计预览](src/shared/design/Preview.astro) 继续作为审核入口。当前栏目页面是临时占位。

阶段预览由 [预览工作流](.github/workflows/preview.yml) 构建发布，进入新阶段时切换预览分支。生产部署尚未配置。
