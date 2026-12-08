# Website

Annouimo 网站的统一前端工程。公开页面静态生成，内容与独立业务服务按需接入。

- [实际预览](https://annouimo-web.github.io/website/) · [写作](https://annouimo-web.github.io/website/writing/) · [设计](https://annouimo-web.github.io/website/design/) · [构建版本](https://annouimo-web.github.io/website/build-info.json)
- [网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md) · [协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)

当前：主页、共享页面结构、写作完整归档与真实内容导入。软件和研究暂为占位，陈列室临时链接至旧站。

日常开发与 GitHub Pages 预览跟随 `dev`，经人工确认的重要阶段合入 `main`。正式 Cloudflare 构建及部署命令已准备；管理员按 [部署说明](docs/deployment.md) 配置 Workers Builds 和域名切换。

本地开发需 Node.js 24、Python 3（`python3 -m pip install -r src/sections/writing/agents/requirements.txt`）及 Git。安装 npm 依赖后，`npm run dev` 或 `npm run build` 会拉取 writing/main 并导入显式公开的文章，生成内容不提交。具体规则见 [导入脚本](src/sections/writing/agents/import_writing.py)。
