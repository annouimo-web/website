# AI 协作

主动读取并遵循组织级[协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)与[网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md)。

- `src/` 分为 `public/`（所有公开页面与软件）、`admin/`（授权管理功能）、`shared/`（共享设计、Markdown 等）、`preview/`（预览入口与设计展示）。各应用内部按需使用 `pages/`（路由入口）、`sections/`（高层页面与栏目实现）、`assets/`（静态资源）。Reader 是软件栏目中的独立功能模块，随 public 构建；设计预览复用真实界面，独立加载模拟数据。
- 源码注释是写给人的工程说明。使用自然、直白的语言，主要解释用途、设计理由和重要限制，不重复代码已经表达的信息。内容较多时用 Markdown 标题、段落、列表和加粗组织，不追求覆盖率，不强制固定结构。确认的设计先写入对应源码注释，再按注释落实。工程级自治资料置于 `docs/agents/`。
- 新建页面或控件前先检查共享布局、设计组件和已有业务模块。公共设计按职责分类，调用者使用明确的公共入口；已有能力不足时按实际需求完善，不另建平行实现。避免为几行相似代码提前抽象。
- 涉及前端体验时，使用 [GitHub Pages](https://annouimo-web.github.io/website/) 预览；核对 [预览版本](https://annouimo-web.github.io/website/revision.txt) 与 Git 提交。预览入口与公开站（public/）、管理端（admin/）、设计（design/）分开；复用真实页面，只使用可公开内容与模拟数据，绝不连接生产管理服务。入口只存在于预览构建。
- `dev` 为长期集成分支；`dev` 和 `feature/*` 推送均发布同一 GitHub Pages 预览，入口注明实际分支与提交，发布串行化。日常成果进入 `dev`。仅在人工明确批准重要阶段后合入 `main`。正式发布通过 main 与 Cloudflare Workers Builds；部署准备与域名切换按 [部署说明](docs/deployment.md)，不未经授权操作生产。
- GitHub Pages 开发预览仅安装依赖、构建和发布，不运行单元测试、产物断言、浏览器测试或联调测试。测试按需执行；正式发布前必须在候选提交上完成 Website release check（合入 main 的 PR 也会触发），涉及 Gallery Worker/D1 时另运行 Gallery integration。验证通过后方可人工批准合入 main。
