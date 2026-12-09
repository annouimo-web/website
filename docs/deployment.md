# Cloudflare 正式部署

public 承载个人内容与公开软件（包括 `/software/reader/`），统一由 Astro 静态构建。Reader 在浏览器中读取公开 GitHub 仓库，无独立 Worker 或服务端仓库接口。其模拟会话只由 preview 的设计页面加载，不进入公开生产构建。

公开网站的部署对象为新建的 Workers Static Assets Worker `annouimo-website`（与 package.json 的 name 一致）。先用 workers.dev 地址验收，再切换 www.annouimo.com；保留旧 Worker annouimo-home 供回退。

## 开发预览与发布前验证

- `Website preview`：dev / feature/* 推送仅安装依赖、静态构建及发布 GitHub Pages。测试失败不得阻塞开发预览。
- `Website release check`：正式发布候选提交按需运行，或在面向 main 的 PR 中触发。保留原预览工作流的单元测试、预览产物断言与浏览器测试，全部通过后再执行独立生产目标构建和 Worker dry-run；不发布生产。
- `Gallery integration`：涉及 Gallery Worker/D1 的改动另按需进行隔离联调，不再随 dev 推送自动执行。
- 正式发布前核对候选提交的检查结果，未通过不得批准合入 main。Cloudflare Workers Builds 仍由 main 触发，不改变生产配置；上述约定依靠人工批准，未配置 GitHub 必需状态检查。新增手动工作流须进入默认分支后才可从 Actions 手动选择运行，合入前可通过 PR 触发或本地运行相同测试。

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

公开站构建仍只导入公开的 Writing 内容。Gallery 接入版本使用 `wrangler.public.jsonc` 将静态公开产物和公开读取 Service Binding 一起部署。接入前先完成隔离环境验收及审批，当前生产流程以 `main` 的实际版本为准。

## 管理端

管理端独立构建 `npm run build:admin`，使用 `wrangler.admin.jsonc` 和独立 Access 应用。全部页面和 API 先经 Worker 验证身份和授权，再调用私有 Gallery RPC。配置要求与本地验收入口见 [陈列室联调交接](agents/gallery-integration-delivery.md)。

## 切换前

1. 构建成功后打开新 Worker 的 workers.dev 地址，检查主页、写作归档及正文、软件和研究占位、Reader、陈列室与实际环境相符的目录入口、/writing/index.xml、/build-info.json。RSS 的正式 URL 固定使用 www.annouimo.com。
2. 确认 build-info 的 website SHA 对应 main，writing SHA 对应此次构建所取内容；不得出现 /website/ 或 /public/ 的预览前缀；预览入口、/design/ 及管理端预览不得进入公开生产产物。
3. 在控制台将 www.annouimo.com 的 Custom Domain 从 annouimo-home 转移至 annouimo-website。保持原根域名跳转至 www，其他子域名不动；若失败则恢复原绑定。先不要删除旧 Worker。
4. 正式域名验证后，再决定是否关闭 workers.dev 入口。后续 main 更新触发正式构建；writing 提交本身不触发，可在 Cloudflare 控制台重建。未来按需添加 Deploy Hook 与 admin。

文档中的 Cloudflare 配置由管理员执行，不代表已实际部署。
