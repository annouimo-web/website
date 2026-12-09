# 陈列室前后端联调交接

Website 以 `1905a9b` 接手，并在联调中纳入并行进入 `dev` 的 Reader 提交 `2d05761`。公开和管理页面保持 Astro 静态生成。公开目录调用 `GalleryPublic`，独立管理 Worker 调用 `GalleryAdmin`。GitHub Pages 继续使用虚构数据和浏览器本地存储。正式切换与历史迁移另行验收。

## 本地入口

需要 Node.js 24、Python 3、同级 `gallery` 检出及公开 Writing/Reader 构建依赖。Gallery 联调版本为 `a14d4f9`，包含 `getOverview`、维护名称上下文和 `backupRepository` 契约。可通过 `GALLERY_DIR` 指定不同路径。

```sh
npm ci
python3 -m pip install -r src/public/sections/writing/agents/requirements.txt
npm exec -- playwright install chromium
(cd ../gallery && npm ci && npm run build)

npm run build:public
npm run build:admin
npm run build:preview
npm run build:workers
npm run test:gallery-integration
npm run dev:gallery
```

`build:workers` 使用两个 Wrangler 配置执行 dry-run。最后一条命令打印回环地址，分别打开 `/gallery/` 的公开目录和管理页面，退出后清除隔离数据。在本地体验入口，回环代理注入临时模拟 Access 身份；浏览器测试另外验证无身份和伪造身份遭拒。模拟 GitHub 提交链接仅用于验证链接格式。

## 接口与环境配置

| Worker | 静态目录 | 绑定与入口 |
| --- | --- | --- |
| [公开配置](../../wrangler.public.jsonc) | `dist/public` | `GALLERY → GalleryPublic`，仅 `GET /api/gallery/catalog` |
| [管理配置](../../wrangler.admin.jsonc) | `dist/admin` | `GALLERY_ADMIN → GalleryAdmin`，经显式 API 获取总览、执行日常操作与维护 |
| GitHub Pages | `dist/preview` | 静态模拟。产物不包含可调用真实服务的 Gallery 地址 |

管理 Worker 先验证 Access JWT 的 RS256 签名、签发方、应用 audience、有效期、主体和邮件授权，再处理全部页面、资产及 API。设置 `ADMIN_ORIGIN` 为获准的 HTTPS 管理域，`ACCESS_ISSUER` 为组织的 Cloudflare Access team origin，`ACCESS_AUDIENCE` 为应用标识，`ACCESS_EMAILS` 为逗号分隔的授权邮箱。Access 策略也须限制对应身份。会话时长由 Access 应用统一决定，Worker 不再额外限制 JWT 签发后的最长时间，仍校验 JWT 的有效期。管理端响应使用 `no-store`。写入要求 POST、同源 Origin、JSON 和自定义请求头。配置关闭 `workers.dev` 和 Worker preview URL。

Gallery 的 `getOverview()` 在单个 D1 批次读取管理视图。维护预览仅返回实际差异及为差异解释所需的名称和经历标识。确认使用原方案和签名。前后备份链接使用 Gallery 返回的仓库名和提交哈希。写入状态未知、写后核验失败和后备份失败分别显示，独立重试只调用备份入口。

## 已验证与下一阶段

本地通过 Website 的 19 项单测、5 项联调测试（含浏览器子场景）、Gallery 和 Reader 两套 Pages 浏览器回归，以及 Gallery 的类型检查和 24 项测试。

- 分别构建 public、admin、preview，两个 Website Worker 完成 Wrangler dry-run。CI 通过独立 [Gallery integration](../../.github/workflows/gallery-integration.yml) 工作流使用固定 Gallery 实现运行浏览器链路。浏览器链路通过真实 Service Binding 调用本地 Gallery Worker，使用实际 Miniflare D1 和模拟 GitHub API。
- 浏览器覆盖 320/390/1280px、Access 拒绝路径与跨站写入、首次开始及重读、未知完成日期、精确记录和撤销、首页重排与增删、清单编辑与归档、公开目录隔离，以及维护冲突、审核过期、故障状态和独立重试。数据库传输不确定性也由 Gallery 的独立测试覆盖。
- 后续云端验收需分别确认测试和生产账户、隔离的 D1 与备份仓库、Access 应用和独立的 Gallery Secret。只读核实 `annouimo-web/gallery-storage` 可见性为私有，默认分支为 `main`，最小凭证、分支权限、实际写入耗时及真实恢复仍需在获准环境验证。历史日期、ID、计量与重叠经历等沿用 Gallery 的独立迁移清单。

历史迁移后的管理详情沿用 Gallery 提供的经历和进度顺序。开始日期未知时，使用最早可靠进度或完成日期确定该经历在详情中的位置，日期标签仍显示实际日期或未知。联调仍只使用合成夹具。
