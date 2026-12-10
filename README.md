# Website

Annouimo 网站的统一前端工程。公开页面静态生成，内容与独立业务服务按需接入。

- [正式网站](https://www.annouimo.com/) · [正式管理端](https://admin.annouimo.com/)
- [预览总入口](https://annouimo-web.github.io/website/) · [公开网站](https://annouimo-web.github.io/website/public/) · [管理端](https://annouimo-web.github.io/website/admin/) · [写作](https://annouimo-web.github.io/website/public/writing/) · [Reader](https://annouimo-web.github.io/website/public/software/reader/) · [设计](https://annouimo-web.github.io/website/design/) · [构建版本](https://annouimo-web.github.io/website/build-info.json)
- [网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md) · [协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)

当前：主页、写作和陈列室已正式上线；软件与研究已在候选版本接入具体软件与研究入口。公开目录和私人管理端通过 [Gallery](https://github.com/annouimo-web/gallery) 的独立 RPC 读取或维护正式业务数据，历史迁移、正式修改方案和 GitHub 备份已经验收，转入按需维护。GitHub Pages 预览仍使用模拟业务数据。本阶段候选版本整合 Reader、软件与研究入口、陈列室分类目录与管理端清单，管理端公开站部署 Hook 已配置，待正式验收。

[陈列室正式上线交接](https://github.com/annouimo-web/gallery/blob/main/docs/agents/production-handoff.md) · [陈列室隔离联调记录](docs/agents/gallery-integration-delivery.md) · [维护页面设计预览](https://annouimo-web.github.io/website/admin/gallery/maintenance/)

Reader 位于公开站的软件栏目 `/software/reader/`，已接入 [Reader Core](https://github.com/annouimo-web/reader/tree/76eac07c1f41acc34e84288e38e54e3068144661)，在纯静态前端中读取 GitHub 公开仓库。支持固定提交阅读、历史与净变化比较、本地已读基准、语义变化、按需行数统计、工程入口与外围内容分类及浏览器缓存；可选本地 GitHub Token、请求额度与旧缓存清理。当前仍处于阶段集成，正式发布须完成回归检查并获人工批准。开发预览见上方 Reader 入口。

日常开发以 `dev` 为集成分支；`dev` 与 `feature/*` 推送均构建并发布到同一 GitHub Pages 预览，入口显示当前分支及提交。重要阶段经人工确认后合入 `main`。正式公开站沿用 Cloudflare Workers Builds；管理端使用独立的 Access Worker 配置。[部署说明](docs/deployment.md)。

本地开发需 Node.js 24、Python 3（`python3 -m pip install -r src/public/sections/writing/agents/requirements.txt`）及 Git。安装 npm 依赖后，`npm run dev` 或 `npm run build` 会拉取 writing/main 并导入显式公开的文章，生成内容不提交。具体规则见 [导入脚本](src/public/sections/writing/agents/import_writing.py)。

`src/public/` 承载公开内容与软件，`src/admin/` 承载需要授权的管理功能，`src/shared/` 提供共享能力，`src/preview/` 提供预览入口与设计示例。`npm run build:public`、`npm run build:admin`、`npm run build:preview` 分别产出 `dist/public/`、`dist/admin/`、`dist/preview/`；`npm run build` 等同公开站构建。
