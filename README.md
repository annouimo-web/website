# Website

Annouimo 网站的统一前端工程。公开页面静态生成，内容与独立业务服务按需接入。

- [预览总入口](https://annouimo-web.github.io/website/) · [公开网站](https://annouimo-web.github.io/website/public/) · [管理端](https://annouimo-web.github.io/website/admin/) · [写作](https://annouimo-web.github.io/website/public/writing/) · [Reader](https://annouimo-web.github.io/website/public/software/reader/) · [设计](https://annouimo-web.github.io/website/design/) · [构建版本](https://annouimo-web.github.io/website/build-info.json)
- [网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md) · [协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)

当前：主页、共享页面结构、写作归档及真实内容导入已完成；软件与研究暂为占位。陈列室公开目录和管理页面已接入 [Gallery](https://github.com/annouimo-web/gallery) 的独立 RPC 入口，并在本地用隔离 D1 和合成数据联调。GitHub Pages 保留共用页面的模拟数据体验。云端联调、备份权限验收与旧数据迁移另行进行。

[陈列室联调验收与接入](docs/agents/gallery-integration-delivery.md) · [维护页面设计预览](https://annouimo-web.github.io/website/admin/gallery/maintenance/)

Reader 位于公开站的软件栏目 `/software/reader/`，已接入 [Reader Core](https://github.com/annouimo-web/reader/tree/dev/core)，在纯静态前端中读取 GitHub 公开仓库。支持固定提交阅读、历史与净变化比较、本地基准和浏览器缓存。开发预览见上方 Reader 入口。

日常开发以 `dev` 为集成分支；`dev` 与 `feature/*` 推送均构建并发布到同一 GitHub Pages 预览，入口显示当前分支及提交。重要阶段经人工确认后合入 `main`。正式公开站沿用 Cloudflare Workers Builds；管理端使用独立的 Access Worker 配置。[部署说明](docs/deployment.md)。

本地开发需 Node.js 24、Python 3（`python3 -m pip install -r src/public/sections/writing/agents/requirements.txt`）及 Git。安装 npm 依赖后，`npm run dev` 或 `npm run build` 会拉取 writing/main 并导入显式公开的文章，生成内容不提交。具体规则见 [导入脚本](src/public/sections/writing/agents/import_writing.py)。

`src/public/` 承载公开内容与软件，`src/admin/` 承载需要授权的管理功能，`src/shared/` 提供共享能力，`src/preview/` 提供预览入口与设计示例。`npm run build:public`、`npm run build:admin`、`npm run build:preview` 分别产出 `dist/public/`、`dist/admin/`、`dist/preview/`；`npm run build` 等同公开站构建。
