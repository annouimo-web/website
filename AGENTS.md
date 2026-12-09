# AI 协作

遵循组织级[协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)与[网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md)。

- `src/` 按职责分为 `pages/`（Astro 路由入口与参数处理）、`sections/`（各栏目实际页面与业务实现）、`shared/`（跨栏目的公共能力）。真实高层页面保留在对应栏目中，公共设计、Markdown 等按职责归入 `shared/`；不提前创建空模块。
- 先按职责组织代码，再按需将复杂实现放入对应模块的 `agents/`。工程级自治文档、调研与迁移记录置于 `docs/agents/`，不与运行代码混放。
- 涉及前端体验时，优先修改真实源码，使用 [GitHub Pages](https://annouimo-web.github.io/website/) 预览；核对 [预览版本](https://annouimo-web.github.io/website/revision.txt) 与 Git 提交。预览入口与公开站（public/）、管理端（admin/）、设计（design/）分开；复用真实页面，只使用可公开内容与模拟数据，绝不连接生产管理服务。入口只存在于预览构建。
- `dev` 为长期开发、集成与预览分支；短期开发分支按需使用 `feature/*` 等，日常成果进入 `dev`。仅在人工明确批准重要阶段后合入 `main`。正式发布通过 main 与 Cloudflare Workers Builds；部署准备与域名切换按 [部署说明](docs/deployment.md)，不未经授权操作生产。
