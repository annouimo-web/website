# Cloudflare 正式部署

公开网站为 Astro 静态站点，部署对象为新建的 Workers Static Assets Worker `annouimo-website`（与 package.json 的 name 一致）。先用 workers.dev 地址验收，再切换 www.annouimo.com；保留旧 Worker annouimo-home 供回退。

## Workers Builds 设置

| 项目 | 值 |
| --- | --- |
| Git 仓库 | annouimo-web/website |
| Worker 名称 | annouimo-website |
| 生产分支 | main |
| 非生产分支构建 | 关闭；dev 与 feature/* 由 GitHub Pages 预览 |
| 根目录 | 仓库根目录（/） |
| Build command | npm run build:cloudflare |
| Deploy command | npm run deploy:cloudflare |
| Build variable NODE_VERSION | 24 |
| Build variable PYTHON_VERSION | 3.12 |

使用 Cloudflare CLI 的静态目录部署形式 `cf deploy ./dist/public`；不会再执行框架自动配置或第二次构建。Cloudflare Builds 自动安装 npm 依赖，构建命令安装 PyYAML 并运行现有内容导入。writing 公开，无需 GitHub Token。不要在 Cloudflare 设置预览环境变量。当前公开站仍为静态站点；未来接入业务数据时添加独立公开读取入口。首次配置时使用 Cloudflare 官方 GitHub 集成，仅授权所需仓库。cf 命令参考：https://developers.cloudflare.com/cf/projects/ 。

## 管理端（待建设）

同一 website 仓库将关联第二个独立 Admin Worker，使用独立构建目标 `npm run build:admin`（`dist/admin/`）及后续专用部署配置，不导入 Writing。公开站只部署 `dist/public/`；综合预览 `dist/preview/` 不部署到 Cloudflare。管理端必须由 Access 保护页面及接口，服务端通过私人管理 Service Binding 调用业务 Worker；公开 Worker 仅绑定公开读取入口。管理端域名暂建议 admin.annouimo.com，实际 Worker 配置、入口和域名待页面与接口建设时落实，不部署当前占位应用。

## 切换前

1. 构建成功后打开新 Worker 的 workers.dev 地址，检查主页、写作归档及正文、软件和研究占位、陈列室旧站外链、/writing/index.xml、/build-info.json。RSS 的正式 URL 固定使用 www.annouimo.com。
2. 确认 build-info 的 website SHA 对应 main，writing SHA 对应此次构建所取内容；不得出现 /website/ 或 /public/ 的预览前缀；预览入口、/design/ 及管理端预览不得进入公开生产产物。
3. 在控制台将 www.annouimo.com 的 Custom Domain 从 annouimo-home 转移至 annouimo-website。保持原根域名跳转至 www，其他子域名不动；若失败则恢复原绑定。先不要删除旧 Worker。
4. 正式域名验证后，再决定是否关闭 workers.dev 入口。后续 main 更新触发正式构建；writing 提交本身不触发，可在 Cloudflare 控制台重建。未来按需添加 Deploy Hook 与 admin。

文档中的 Cloudflare 配置由管理员执行，不代表已实际部署。
