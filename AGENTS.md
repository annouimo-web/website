# AI 协作

主动读取并遵循组织级[协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)与[网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md)。

- `src/` 分为 `public/`（所有公开页面与软件）、`admin/`（授权管理功能）、`shared/`（共享设计、Markdown 等）、`preview/`（预览入口与设计展示）。各应用内部按需使用 `pages/`（路由入口）、`sections/`（高层页面与栏目实现）、`assets/`（静态资源）。软件栏目展示实际软件的下载及仓库入口；研究栏目直接链接研究仓库。独立桌面应用不进入网站运行时。设计预览复用仍在维护的真实界面，独立加载模拟数据。
- 有一定规模的开发前先阅读根目录 `semantic.toml`，了解现有工程职责、关键建设方式及可复用能力。涉及职责、文件组织或建设方式变化时同步调整语义；也可在讨论阶段先登记计划路径。语义只补充真实工程及计划建设的路径，不追求覆盖率。
- 当次开发的具体方案保留在对话或交接上下文中，审核时结合已确认的方案、真实源码和 Git 变更；不要求设计先落库、单独提交或长期维护实现说明。需要了解实现时按需阅读源码。
- 重要且难以从源码推知、会影响未来维护决策的设计理由，在相关源码中以简短、直白的自然语言保留。不重复描述具体实现，不规定注释位置、格式或覆盖率。必要研究材料按实际职责与用途组织，不设置 AI 专用目录。已有历史资料按需保留。
- 新建页面或控件前先检查共享布局、设计组件和已有业务模块。公共设计按职责分类，调用者使用明确的公共入口；已有能力不足时按实际需求完善，不另建平行实现。避免为几行相似代码提前抽象。
- 涉及前端体验时，使用 [GitHub Pages](https://annouimo-web.github.io/website/) 预览；核对 [预览版本](https://annouimo-web.github.io/website/revision.txt) 与 Git 提交。预览入口与公开站（public/）、管理端（admin/）、设计（design/）分开；复用真实页面，只使用可公开内容与模拟数据，绝不连接生产管理服务。入口只存在于预览构建。
- `dev` 为长期集成分支；`dev` 和 `feature/*` 推送均发布同一 GitHub Pages 预览，入口注明实际分支与提交，发布串行化。日常成果进入 `dev`。仅在人工明确批准重要阶段后合入 `main`。正式发布通过 main 与 Cloudflare Workers Builds；部署准备与域名切换按 [部署说明](docs/deployment.md)，不未经授权操作生产。
- GitHub Pages 开发预览仅安装依赖、构建和发布，不运行单元测试、产物断言、浏览器测试或联调测试。测试按需执行；正式发布前必须在候选提交上完成 Website release check（合入 main 的 PR 也会触发），涉及 Gallery Worker/D1 时另运行 Gallery integration。验证通过后方可人工批准合入 main。

## 旧 Web Reader 退役

Arbor v0.2.0 已正式发布（[Release](https://github.com/Annouimo/Arbor/releases/tag/v0.2.0)），替代旧 Web Reader。以下为本轮已确认的设计，尚待实现；完成后将有效的长期约定融入上文与实际工程，去掉一次性任务说明。

- 完整移除旧 `src/public/sections/software/reader/` 及 `src/public/pages/software/reader/`，删除 Reader 专用设计预览、模拟 Git 会话、浏览器测试和预览导航入口。旧 `/software/reader/` 与设计预览路由不再生成，不保留兼容页或跳转，不建设 Arbor URL Scheme 或浏览器联动。
- 软件与研究条目按 `src/public/sections/Catalog.astro` 的设计注释调整。删除 `@annouimo-web/reader` Git 依赖，重新生成 npm 锁文件；仅删除经实际引用检查确认无使用者的依赖、样式、图标与组件，保留 Writing、Gallery 和公共设计仍使用的 Markdown、KaTeX、高亮等能力。
- 同步现有 README、部署说明、语义树、构建说明及发布检查，删除过时的现行 Reader 约定；原有研究记录和 Git 历史保留。不得删除 Arbor 仓库、历史分支、Release 或用户数据。
- 在 dev 自主一次性完成清理，运行 Website release check 的完整验证，检查 public/admin/preview 构建、软件与研究入口、旧路由缺失、写作正文/RSS、陈列室及管理端的既有回归测试和 Worker dry-run。更新专用断言而非削弱其他测试。核对 GitHub Pages 实际预览与候选提交，提供精简的结果和未通过项。
- 本轮不改变其他网站产品设计、服务接口、数据、域名、Cloudflare 配置或 Arbor。只提交并推送 dev，待人工审核后另行批准合入 main 和生产发布。
