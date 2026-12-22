# Website

Annouimo 网站的统一前端工程。公开页面静态生成，内容与独立业务服务按需接入。

- [正式网站](https://www.annouimo.com/) · [正式管理端](https://admin.annouimo.com/)
- [预览总入口](https://annouimo-web.github.io/website/) · [公开网站](https://annouimo-web.github.io/website/public/) · [管理端](https://annouimo-web.github.io/website/admin/) · [写作](https://annouimo-web.github.io/website/public/writing/) · [软件](https://annouimo-web.github.io/website/public/software/) · [研究](https://annouimo-web.github.io/website/public/research/) · [设计](https://annouimo-web.github.io/website/design/) · [构建版本](https://annouimo-web.github.io/website/build-info.json)
- [网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md) · [协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)

当前：主页、写作和陈列室已正式上线；软件与研究已在候选版本接入具体软件与研究入口。公开目录和私人管理端通过 [Gallery](https://github.com/annouimo-web/gallery) 的独立 RPC 读取或维护正式业务数据，历史迁移、正式修改方案和 GitHub 备份已经验收，转入按需维护。GitHub Pages 预览仍使用模拟业务数据。管理端公开站部署 Hook 已配置，待正式验收。

[陈列室正式上线交接](https://github.com/annouimo-web/gallery/blob/main/docs/agents/production-handoff.md) · [陈列室隔离联调记录](docs/agents/gallery-integration-delivery.md) · [维护页面设计预览](https://annouimo-web.github.io/website/admin/gallery/maintenance/)

软件和研究条目仅维护 [catalog.json](src/public/sections/catalog.json)，按数组顺序展示。填写名称、简介及 GitHub 的 `owner/repo`。软件默认链接最新发布，`"release": "all"` 指向全部版本。研究条目默认链接仓库；独立静态演示可指定站内 `path`，需要离线下载时指定 `download`，源码图标仍链接仓库。

按需创建 `dev` 或 `feature/*` 分支，不要求长期保留开发分支；推送到这些分支均构建并发布到同一 GitHub Pages 预览，入口显示当前分支及提交。正式发布检查通过并经人工确认后合入 `main`。正式公开站沿用 Cloudflare Workers Builds；管理端使用独立的 Access Worker 配置。[部署说明](docs/deployment.md)。

本地开发需 Node.js 24、Python 3.12+（仅标准库）及 Git。安装 npm 依赖后，`npm run dev` 或 `npm run build` 会拉取 writing/main 与 notes/main 并按 `publishing.toml` 导入全部正式文章，生成内容不提交。Writing 与 Notes 采用相同内容格式；分类由各自 publishing.toml 定义，同名同 slug 合并。预览及正式构建默认均读取两个内容仓库的 main。具体规则见 [统一导入器](src/public/sections/writing/importer/import_content.py) 与 [内容导入约定](src/public/sections/writing/importer/content.md)。

`src/public/` 承载公开页面与栏目，`src/admin/` 承载需要授权的管理功能，`src/shared/` 提供共享能力，`src/preview/` 提供预览入口与设计示例。`npm run build:public`、`npm run build:admin`、`npm run build:preview` 分别产出 `dist/public/`、`dist/admin/`、`dist/preview/`；`npm run build` 等同公开站构建。
