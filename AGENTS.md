# AI 协作

主动读取并遵循组织级[协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)与[网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md)。

- `src/` 分为 `public/`（公开页面与栏目）、`admin/`（授权管理功能）、`shared/`（共享设计、Markdown 等）、`preview/`（预览入口与设计展示）。各应用内部按需使用 `pages/`（路由入口）、`sections/`（高层页面与栏目实现）、`assets/`（静态资源）。软件栏目名称和下载图标链接 GitHub Releases，GitHub 图标链接项目仓库；研究栏目默认链接研究仓库；已发布独立静态演示的条目可通过 catalog.json 的 path 链接到站内资产，有离线产物时可通过 download 提供下载，GitHub 图标仍指向源码仓库。独立桌面应用不进入网站运行时。设计预览复用仍在维护的真实界面，独立加载模拟数据。
- 按通用约定维护根目录 `semantic.toml`，仅标注真实路径，使用 `description` 补充必要描述；开发前结合已有工程语义与真实源码了解现状。
- 新建页面或控件前先检查共享布局、设计组件和已有业务模块。公共设计按职责分类，调用者使用明确的公共入口；已有能力不足时按实际需求完善，不另建平行实现。
- 涉及前端体验时，使用 [GitHub Pages](https://annouimo-web.github.io/website/) 预览；核对 [预览版本](https://annouimo-web.github.io/website/revision.txt) 与 Git 提交。预览入口与公开站（public/）、管理端（admin/）、设计（design/）分开；复用真实页面，只使用可公开内容与模拟数据，绝不连接生产管理服务。入口只存在于预览构建。
- 开发分支按需从 `main` 或合适的现有分支建立，不要求长期保留 `dev`。推送 `dev` 或 `feature/*` 均发布同一 GitHub Pages 预览，入口注明实际分支与提交，发布串行化。完成阶段并确认未遗留独有成果后可清理开发分支。仅在通过正式发布检查并经人工明确批准后合入 `main`。正式发布通过 main 与 Cloudflare Workers Builds；部署准备与域名切换按 [部署说明](docs/deployment.md)，不未经授权操作生产。
- GitHub Pages 开发预览仅安装依赖、构建和发布，不运行单元测试、产物断言、浏览器测试或联调测试。测试按需执行；正式发布前必须在候选提交上完成 Website release check（合入 main 的 PR 也会触发），涉及 Gallery Worker/D1 时另运行 Gallery integration。验证通过后方可人工批准合入 main。
