# AI 协作

遵循组织级[协作约定](https://github.com/annouimo-web/.github/blob/main/docs/collaboration.md)与[网站重构总纲](https://github.com/annouimo-web/.github/blob/main/docs/architecture.md)。

- 真实高层页面源码保留在 `src/pages/`；当前将非核心样式委托至 `agents/`，其他组织方式随实际需求演进。
- 仅实施当前已确认的阶段。预览、生产部署与迁移须遵守已确认的安全边界，不自行合入 main。
- 当前仅初始化静态骨架，未配置部署。后续按实际成果确认技术选型与预览流程。
