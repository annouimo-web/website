# AI 协作

遵循组织级[协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)与[网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md)。

- 真实高层页面源码保留在 `src/pages/`；复杂实现与工作材料可委托至 `agents/`，组织方式按实际需求演进。
- 涉及前端体验时，优先修改真实源码，使用 [GitHub Pages](https://annouimo-web.github.io/website/) 预览；核对 [预览版本](https://annouimo-web.github.io/website/revision.txt) 与 Git 提交。仅使用可公开内容与数据。
- 仅实施当前已确认的阶段；不自行合入 `main` 或发布生产。
