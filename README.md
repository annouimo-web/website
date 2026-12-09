# Website

Annouimo 网站的统一前端工程。公开页面静态生成，内容与独立业务服务按需接入。

- [预览总入口](https://annouimo-web.github.io/website/) · [公开网站](https://annouimo-web.github.io/website/public/) · [管理端](https://annouimo-web.github.io/website/admin/) · [写作](https://annouimo-web.github.io/website/public/writing/) · [设计](https://annouimo-web.github.io/website/design/) · [构建版本](https://annouimo-web.github.io/website/build-info.json)
- [网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md) · [协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)

当前：主页、共享页面结构、写作完整归档与真实内容导入。软件和研究暂为占位，陈列室临时链接至旧站。Pages 预览入口、公开站、管理端与设计预览分开，管理端正在以模拟数据建设陈列室首页，首轮集中验证统一进度控件（点击格子直接记录、精确数值输入、局部窗口及撤销）。[陈列室交互预览](https://annouimo-web.github.io/website/admin/gallery/)，不连接真实业务数据。

日常开发以 `dev` 为集成分支；`dev` 与 `feature/*` 推送均构建并发布到同一 GitHub Pages 预览，入口显示当前分支及提交。重要阶段经人工确认后合入 `main`。正式公开站沿用 Cloudflare Workers Builds；管理端独立 Worker 待实现，不部署占位应用。[部署说明](docs/deployment.md)。

本地开发需 Node.js 24、Python 3（`python3 -m pip install -r src/public/sections/writing/agents/requirements.txt`）及 Git。安装 npm 依赖后，`npm run dev` 或 `npm run build` 会拉取 writing/main 并导入显式公开的文章，生成内容不提交。具体规则见 [导入脚本](src/public/sections/writing/agents/import_writing.py)。

`src/public/`、`src/admin/`、`src/shared/`、`src/preview/` 分别负责公开站、管理端、共享能力与预览入口。`npm run build:public`、`npm run build:admin`、`npm run build:preview` 分别产出 `dist/public/`、`dist/admin/`、`dist/preview/`；`npm run build` 等同公开站构建。
