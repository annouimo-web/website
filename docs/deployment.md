# Cloudflare 正式部署

公开网站为 Astro 静态站点，部署至 Workers Static Assets Worker `annouimo-website`，正式域名为 www.annouimo.com。陈列室通过独立公开 RPC 读取业务数据；管理端使用 admin.annouimo.com。

软件和研究栏目通常使用外部链接。自由学习启动会作为已构建静态产物置于 src/public/assets/research/free-learning/，随公开站部署；不执行该仓库的构建程序；同目录保存单文件离线版 kickoff.html，研究栏目下载图标直接下载该文件，与正式演示一同更新。独立桌面软件无需网站部署或业务数据迁移。

## 开发预览与发布前验证

- `Website preview`：按需创建 dev 或 feature/* 分支；推送后仅安装依赖、静态构建及发布 GitHub Pages。无需长期保留 dev。测试失败不得阻塞开发预览。
- `Website release check`：正式发布候选提交按需运行，或在面向 main 的 PR 中触发。保留原预览工作流的单元测试、预览产物断言与浏览器测试，全部通过后再执行独立生产目标构建和 Worker dry-run；不发布生产。
- `Gallery integration`：涉及 Gallery Worker/D1 的改动另按需进行隔离联调，不随开发分支推送自动执行。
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

公开站构建读取 writing/main 与 notes/main 中的正式文章和 publishing.toml；不读取 dev 草稿；构建时仅导入正文和资源，不执行内容仓库的构建程序。Gallery 接入版本使用 `wrangler.public.jsonc` 将静态公开产物和公开读取 Service Binding 一起部署。接入前先完成隔离环境验收及审批，当前生产流程以 `main` 的实际版本为准。

## 管理端

管理端独立构建 `npm run build:admin`，使用 `wrangler.admin.jsonc` 和独立 Access 应用。全部页面和 API 先经 Worker 验证身份和授权，陈列室接口再通过 `GALLERY_ADMIN` 调用 `annouimo-gallery` 的 `GalleryAdmin` RPC。公开站的 `GALLERY` 绑定同一 Worker 的 `GalleryPublic` 入口，二者不直接绑定 D1。配置要求与本地验收入口见 [陈列室联调交接](agents/gallery-integration-delivery.md)。

## 手动部署公开站

在 annouimo-website 的 Settings → Builds → Deploy Hooks 创建绑定 main 的 admin-deploy Hook。将 URL 作为 annouimo-admin 的运行时 Secret `WEBSITE_DEPLOY_HOOK` 保存（不是构建变量）；不要写入 Git 或传给浏览器。管理端 /deployment/ 对照公开站 build-info.json 与 website/main、writing/main、notes/main，手动 POST 触发构建。返回构建 ID 只表示请求已接受，最终结果以 Cloudflare 构建记录与实际 build-info.json 为准。GitHub Pages 预览只模拟请求；不配置 Hook 时生产按钮禁用。无需新增 Token、数据库或 Worker。

## 正式发布与验收

2026-12-09 陈列室正式接入公开站，后端、管理端、公开站已部署，真实修改方案与备份验收通过。旧 Worker、域名绑定及旧 Access 已退役，旧 D1 暂留。详细结果和未独立验证事项见 [正式上线交接](https://github.com/annouimo-web/gallery/blob/main/docs/agents/production-handoff.md)。

1. 涉及 Gallery 接口变更时，先部署兼容的新后端并验证管理端；必要时临时暂停公开站自动构建，验收后恢复。
2. 经人工批准的 main 提交触发 Workers Builds；`wrangler.public.jsonc` 在部署时配置 `GALLERY` → `annouimo-gallery` 的 `GalleryPublic` 入口，无需手工增加绑定或密钥。
3. 构建成功后在 www.annouimo.com 检查主页、写作归档及正文、软件与研究精选入口（核对软件发布页、源码与研究仓库链接）、陈列室、/writing/index.xml、/build-info.json。确认 website SHA 对应发布提交，writing 与 notes SHA 对应构建所取内容；不得出现预览前缀或管理端预览。
4. 检查 /api/gallery/catalog 仅返回符合公开条件的作品摘要，不暴露未产生经历的作品、私人清单或历史记录；管理 API 不得通过公开站访问。
5. 保持 www 的现有域名绑定和根域名跳转；workers.dev 与 preview URLs 关闭。验收失败时可回退公开站 Worker 版本；旧陈列室已退役，不再依赖旧 Worker 或旧域名；旧 D1 暂留，仅经人工确认后清理。
6. 后续 main 更新触发正式构建；writing 与 notes 提交本身不触发；需要同步内容时在管理端手动重新部署公开站。

Cloudflare 配置由管理员执行；实际部署与验收结果以正式环境为准。
