# Gallery 前后端联调交接

维护页初版已获人工认可，细节优化延后。本轮集中实现现有陈列室前端与真实后端的接入，不重新设计页面。

## 接手基线

- Website：dev（维护预览实现 1791046，构建、浏览器测试及 GitHub Pages 发布通过）。先读 README、AGENTS、组织约定及 [维护预览记录](gallery-maintenance-preview.md)，核实 dev 最新提交与并行 Reader 工作。
- Gallery：annouimo-web/gallery 的 dev，已验收基线 [5aadb96](https://github.com/annouimo-web/gallery/tree/5aadb96222a38dd0a039c3dc9380eb1d963f7d14)，[交付及接口说明](https://github.com/annouimo-web/gallery/blob/5aadb96222a38dd0a039c3dc9380eb1d963f7d14/docs/agents/backend-delivery.md)、[Worker RPC](https://github.com/annouimo-web/gallery/blob/5aadb96222a38dd0a039c3dc9380eb1d963f7d14/src/worker.ts)。实际接入前核对后端最新版本。后端本地 CI 已通过，真实 Cloudflare/GitHub 尚待验收。

## 实现范围（一次完成）

1. 保持 Astro 静态页面及已有设计。公开站 Worker 只绑定 GalleryPublic，管理站独立 Worker 只绑定 GalleryAdmin；浏览器走各自同源、明确允许的 API，不直接访问 Gallery 或凭证。建立必要构建/部署配置；公开目录按需读取，不引入 SSR。管理页面及全部 API 由 Access 身份认证与授权保护（服务端验证 JWT、issuer/audience、授权身份及有效期；防止其他域名或 worker.dev 绕过；写请求限制同源及方法并做必要 CSRF 防护）。任何私人数据或结果不进入公开构建、公共缓存或 GitHub Pages。
2. 以现有页面作为交付基础，接入公开目录、管理首页、作品库、作品详情、清单及全部已确认的日常交互。不要把 demo-store 当作真实数据权威。生产和联调使用真实接口，GitHub Pages 继续使用虚构本地数据；统一异步读取与写入接口，失败不假装成功，处理重复提交、加载及空数据。同步 Work/Experience/ProgressRecord/Home/Collection 的真实模型，完成事实独立于日期，后端生成 UUID，历史 ID 保留。类型从后端读取。
3. 维护页复用现有 Maintenance.astro 与差异展示，不进行新一轮视觉重构。真实模式调用 backupNow、previewPlan、confirmPlan；预览只读，确认原样提交方案及签名，编辑或失效后必须重新预览。按实际差异显示各业务对象及首页前后顺序，名称优先且保留 ID，清单 Markdown 及引用遵循 Gallery CommonMark 规则（特别是转义、代码节点、HTML，禁用原始 HTML）；展示 reinterpretedProgress。若当前契约不能完整解析名称，最小补足同一审核视图所需信息并记录变更，不把完整私人快照暴露给公开端。支持粘贴、上传、整体执行、错误复制、真实前后备份链接。按后端所有状态区分未写入、结果未知、已写入验证失败、已写入后备份失败；不自动重复执行，后备份失败仅重试备份。不建设现场编辑、选择性执行、历史、在线恢复或方案暂存。模拟示例控制仅在预览存在。
4. 联调环境先本地完整运行，使用隔离 D1、合成数据和模拟 GitHub（或经另行批准的非生产私有仓库）。补实际浏览器端到端测试：开始、再次开始、完成日期未知、进度记录撤销、首页维护、清单读写、公开摘要不泄露私人信息；维护正常/冲突/审核过期/前备份失败/数据库不确定/写后验证失败/后备份失败及独立重试。验证 320/390/1280px 布局及已有其他栏目测试、公开/管理/预览分别构建和产物隔离、拒绝未授权及跨站请求。提交配置模板与必要命令，记录实际测试结果。不要用仅 Mock 测试代替本地真实 RPC/D1 联调。
5. Gallery 侧只在接口接入确实需要时进行最小修正，跨仓库变更说明原因、分别测试并提交；保留六业务表和现有约束。真实备份提交说明可使用修改方案 description（防止敏感内容泄露到不受授权范围）。不要顺手重构 Reader、其他栏目或调整已审核界面。

## 环境与后续边界

- 2026-12-09 接手复核：GitHub 仓库元数据已显示 `annouimo-web/gallery-storage` 为私有（默认分支 `main`）；这仅确认可见性，不代表备份凭证、写入权限、分支保护、真实写入和恢复已验收。真实数据写入前仍须复核私有性、目标/分支及最小权限凭证、各环境独立 REVIEW_SECRET；不在代码、测试输出或浏览器泄露密钥。预览 Worker/D1/备份与生产完全隔离。云端部署前另行确认资源、账号、Access 和凭证；本任务可完成本地联调、环境配置准备，不擅自操作真实云端资源。
- 旧陈列室继续服务。不得执行真实迁移、覆盖旧数据、切域名、改生产分支或合入 main；不得将私人数据用于公开预览。真实历史数据迁移调研、私有备份验收及正式切换是后续独立任务。
- 按需开短期分支，完成后向 dev 提交或 PR。交付实际运行入口、代码提交、测试结果、未验证边界及需要人工决定的问题。不必分阶段征求普通工程决策。维护页细节后续统一优化。
