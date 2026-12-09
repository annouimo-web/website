# Website

Annouimo 网站的统一前端工程。公开页面静态生成，内容与独立业务服务按需接入。

- [预览总入口](https://annouimo-web.github.io/website/) · [公开网站](https://annouimo-web.github.io/website/public/) · [管理端](https://annouimo-web.github.io/website/admin/) · [写作](https://annouimo-web.github.io/website/public/writing/) · [Reader](https://annouimo-web.github.io/website/reader/) · [设计](https://annouimo-web.github.io/website/design/) · [构建版本](https://annouimo-web.github.io/website/build-info.json)
- [网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md) · [协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)

当前：主页、共享页面结构、写作归档及真实内容导入已完成；软件与研究暂为占位。陈列室公开目录、管理首页、作品库、清单及作品详情的第一轮前端设计已通过人工审核和浏览器测试。预览使用共享虚构数据及浏览器本地存储，支持开始、再次开始、记录进度、撤销、完成及首页维护；作品统一持有计量方式。正式公开站仍链接旧陈列室，管理端不连接真实数据。

[Gallery](https://github.com/annouimo-web/gallery) 后端已完成本地验证。Website 的 [维护页面初版](https://annouimo-web.github.io/website/admin/gallery/maintenance/) 已获人工认可，细节优化延后。下一阶段按 [前后端联调交接](docs/agents/gallery-integration-handoff.md) 集中接入真实业务接口；GitHub Pages 保持模拟数据，生产切换及旧数据迁移另行验收。

Reader 的固定公开快照前端原型已得到阶段性认可，下一步由 [Reader Core](https://github.com/annouimo-web/reader/tree/dev/core) 建设真实 GitHub 数据获取与缓存，接入后继续调整前端细节。Reader 暂不连接运行时 GitHub API，未部署生产。

日常开发以 `dev` 为集成分支；`dev` 与 `feature/*` 推送均构建并发布到同一 GitHub Pages 预览，入口显示当前分支及提交。重要阶段经人工确认后合入 `main`。正式公开站沿用 Cloudflare Workers Builds；管理端独立 Worker 待实现，不部署占位应用。[部署说明](docs/deployment.md)。

本地开发需 Node.js 24、Python 3（`python3 -m pip install -r src/public/sections/writing/agents/requirements.txt`）及 Git。安装 npm 依赖后，`npm run dev` 或 `npm run build` 会拉取 writing/main 并导入显式公开的文章，生成内容不提交。具体规则见 [导入脚本](src/public/sections/writing/agents/import_writing.py)。

`src/public/`、`src/admin/`、`src/reader/`、`src/shared/`、`src/preview/` 分别负责公开站、管理端、Reader、共享能力与预览入口。`npm run build:public`、`npm run build:admin`、`npm run build:reader`、`npm run build:preview` 分别产出 `dist/public/`、`dist/admin/`、`dist/reader/`、`dist/preview/`；`npm run build` 等同公开站构建。
