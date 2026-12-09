# Reader 阶段建设总结：从工程阅读到源码审核

记录范围：2026-12-09 至 2026-12-10（北京时间），本轮 Reader 研究、开发与协作方式试验。由 ChatGPT（GPT-6.2）根据对话、仓库阶段记录和提交历史整理，供后续开发及 AI 交接；未逐项重新运行程序。历史候选方案不作为现行要求。

## 1. 重新开始 Reader

12 月 3 日曾暂停 Reader，先在电推进研究和真实软件工程中实践人与 AI 的协作，不依赖一套工具证明方法成立。本轮重新审视这些经验：人需要了解工程结构、关键技术选择和真实成果，而不需要逐项管理 AI 的实施过程。研究项目还需要连续理解理论、算法和实验；软件工程则尤其关心模块划分、公共能力复用、是否过度实现及改动的真实影响。

此前 Claristruct 尝试独立组织知识对象、维护知识与源码的对应关系。逐步认识到这些机制本身也有维护成本，故回到普通文件、目录和 Git。Reader 的目标不再是建立强约束知识系统或 IDE，而是降低阅读、切换版本和审核真实工程的成本。GitHub 网页阅读、切换分支和本地维护多个工作树的不便，也构成独立的产品需求。

比较本地裸 Git、桌面封装及 Web 后，选择静态 Web 应用：浏览器直接请求 GitHub，少量设置存 localStorage，公开 Git 对象存 IndexedDB。前端集中于 website 以直接复用设计组件；独立的 TypeScript Core 负责仓库数据和缓存，不反向依赖前端。Reader 仓库迁至 annouimo-web，先以 dev/core 推进，原有历史保留。

早期认识与取舍详见 Reader 的[实践回顾](https://github.com/annouimo-web/reader/blob/1b00848fb5a88b9f1b9145bbc1d17d960e1262a5/docs/agents/2026-12-09-practice-and-reader-reconsideration.md)和[Web 架构记录](https://github.com/annouimo-web/reader/blob/1b00848fb5a88b9f1b9145bbc1d17d960e1262a5/docs/agents/2026-12-09-web-architecture-decision.md)。

## 2. 从原型到真实仓库

先用固定公开快照试验前端，再按真实体验设计 Core，而不是先设计一套完整接口。多列目录、压缩树和正文共享选中路径；空间不足时压缩上层目录，窄屏优先正文。用户认为组织和仓库不必各占一列，改为顶栏选择；只有存在切换需求时才显示选择控件，复用网站的公共 Select。经数轮调整，用户认可整体布局，要求先接入真实数据。原型记录见 [2026-12-09-reader-prototype.md](2026-12-09-reader-prototype.md)，原型基线 [5817e1d](https://github.com/annouimo-web/website/commit/5817e1ddfa67e65cfb4597949c73eadda99ceaed) 已完成当时的构建、浏览器集成测试和部署。

Core 的设计重点是固定提交 Snapshot：一次获取完整目录，文件按需读取；可变引用需要刷新，不变的 Git 对象按 SHA 缓存。追踪分支与正在阅读的提交分开，发现新版本只提示，不自动改变阅读内容。本地设置与可清理的缓存分开；临时网络故障不等于访问权限撤销。内部资源与文件读取固定到同一版本。Core 不持有前端的阅读会话，也不预建常驻同步服务。

认证曾考虑 PAT、浏览器保存凭证和 Cloudflare Worker Secret。用户指出代理会改变纯静态部署的性质，并重新评估实际需要：主要阅读的软件与研究仓库都是公开的，于是决定暂不支持私有仓库，先匿名访问。Core 接口草案以带注释的高层代码记录共识，具体接口随实施确定。详见[Core 设计过程](https://github.com/annouimo-web/reader/blob/1b00848fb5a88b9f1b9145bbc1d17d960e1262a5/docs/agents/2026-12-09-core-design.md)。

Codex 完成初版 Core 和真实前端接入，website 通过 npm Git 依赖锁定 Core 提交，而不复制实现。真实数据接入见 [2d05761](https://github.com/annouimo-web/website/commit/2d05761ec595ba2f9b21b7a0d66479ca674ae61c)。当时手机端仓库列表无法刷新，实际是 VPN 共享出口的匿名 API 限额耗尽；关闭 VPN 后用户确认恢复。评估了请求数量、Raw 读取等方案后决定暂缓限额优化，不引入认证机制。冷缓存进入仓库约需数次请求，实际用量随仓库列表、文件和历史分页变化，尚无完整使用测量。

随后实现文件类型及 agents 专用图标。用户提出 HTML 等资源预览，认为自己可控仓库的安全顾虑不必被无限放大；讨论自包含与多文件静态网页后，考虑实现成本及已有 Pages 预览，决定先做 Git Diff。暂缓预览并不改变现有安全边界：只读、不执行仓库代码。

## 3. Git 面板与预览流程

用户提出将 Git 操作集中到一个面板并绘制提交图。先用模拟历史体验，再接入真实历史。追踪分支、阅读提交与本地比较基准分开；选中提交不等于切换版本；关闭面板不结束比较。同一仓库的两个固定提交可以比较净变化，不要求祖先关系，也不建立审核通过状态。提交图根据真实父子关系绘制，历史按需加载；目录显示两版本路径，删除文件仍可读取旧版本。

模拟预览曾出现提交图布局、重绘和变更提示问题，用户根据实际截图要求改进。图的计算与 SVG 绘制分离，正式界面和预览复用实现。详见[设计预览记录](2026-12-09-git-panel-preview.md)、[真实接入记录](2026-12-09-git-panel-integration.md)及 [8dec0ce](https://github.com/annouimo-web/website/commit/8dec0ce1027ebb8a64099453b6f0fa884ffd9dd4)。

本轮多次预览构建失败，其中包括测试代码和迁移引用问题；发生分支冲突时，用户也要求停止在冲突状态下继续改动，另开分支处理。用户再次指出开发预览应该尽快提供视觉反馈，测试应放在正式发布前或按需执行，而不是阻塞每次预览。已恢复快速预览与 release check 分工（[b43e7c5](https://github.com/annouimo-web/website/commit/b43e7c513266985fc366cbbf585cd630c475b12e)、[9ff73c3](https://github.com/annouimo-web/website/commit/9ff73c3f0d6ae0b281217f538ecb82bbe567ea18)）。这不是取消测试；预览构建成功不能证明回归通过。

## 4. 本轮最重要的认识：源码注释与审核

Reader 自身成为协作方式的试验对象。初期按旧约定将复杂实现移入 agents/，外层保留带注释的高层代码。然而用户实际审核时仍无法轻松读懂 mountReader，指出大段 DOM、协调逻辑和样板代码不值得逐行阅读。他希望认识真实工程有没有过度实现、是否复用 shared、模块划分是否合理，而非仅仅了解入口调用了什么。

几轮局部整改后，用户提出两个判断依据：暴露的信息应能消除重要的不确定性；隐藏的代码应能从注释或调用名大致推知。即使某句技术描述准确，如果是既定设计的必然结果，仍可能是噪音。单独维护 agents/README 也难以使人自然核对描述与实际实现。

由此转向将设计说明直接写在源码中。注释不是逐行翻译代码，而是说明重要行为、选择及边界；一段注释可覆盖多个相关函数。正式代码按工程职责组织，不再按人和 AI 的分工划目录。Reader 负责按需折叠代码，Git 负责记录设计与实现的变化，不新增知识格式、覆盖检查或人工审核门禁。

实际试验分为三次：

- **高亮迁移**：用户发现深色主题对比度差、Astro 前置脚本无高亮。比较 Highlight.js 与 Shiki 后，确认统一 Shiki，只共享主题与配色，保留公开站构建期和 Reader 浏览器运行时的不同流程。先提交设计注释 [ba8112e](https://github.com/annouimo-web/website/commit/ba8112eb76593f08b94aad9b4153a126f546edd4)，再实施 [0b43999](https://github.com/annouimo-web/website/commit/0b43999b72c1c5d3eb2762cc6aa6af179c4ab345)。AI 自主选择 JavaScript 正则引擎、语言按需加载及纯文本回退。用户指出实施时重写原设计注释导致 Diff 难以审阅；[4abb451](https://github.com/annouimo-web/website/commit/4abb451efb5b87b4bb6c0f21e5bb6f2b9b33f4fc) 恢复注释连续性。
- **注释阅读与比较**：用户要求比较视图高亮、柔和的深色 Diff、文件树只在最低可见层级提示变化，并试验注释和源码分离。确认只保留注释阅读及原始代码两个模式，默认像读文档一样阅读注释，点击段落原地展开代码，不重复显示箭头、行数和提示文字。没有注释的代码仍有入口；注释未变而代码有变化时用细线提示。复用 Shiki 的语法分类，不以字符串匹配判断注释；初版只分离 TS、JS、Astro、CSS 等支持语言中的独立注释行，按顺序关联后续代码，不建立语法树层级协议。设计 [bb94658](https://github.com/annouimo-web/website/commit/bb946587bf0cb12c3df24958043e6babcf0d42e6)，实现 [db149ee](https://github.com/annouimo-web/website/commit/db149ee589d0d2db2fecf8b37cf47e577c626e5c)。用户实际体验后认为好得多，并指出它低成本地提供了改动摘要，但注释噪音仍多。
- **阅读粒度和语言**：以 review.ts 为样板，将逐函数的说明改成四段主要注释，整体在前、细节在后；多写几个易懂的字，比压缩成抽象术语更有价值。先整理 reading/（[72768e4](https://github.com/annouimo-web/website/commit/72768e4b454fed9afbdd682fc32395a8d4941cd1)），用户认可，再整理整个 Reader。取消前端三个 agents/，合并重复入口，CSS 按职责归位，保留 Git 图计算与绘制的合理分工；分别提交 [7b2dab6](https://github.com/annouimo-web/website/commit/7b2dab62ad713d306036ed8e707be1721fe64724)、[b9fd713](https://github.com/annouimo-web/website/commit/b9fd71308ff6f2e6cb87f9d3540e2bee3c7b96fb)、[d46c841](https://github.com/annouimo-web/website/commit/d46c84102ae5be2d93f86882b2e8f6705f1749db)。未以减少代码量为目标，未重新验证所有交互。

目前形成的工作方式：讨论中确定重要技术决策，必要时先将共识以“待实现设计”注释写入相应源码并单独提交；实施时保留仍然有效的表述，移除草案标记，增量补充 AI 新作出的重要选择；人工通过 Reader 和实际预览审核，必要时展开代码。小任务不必有独立设计提交。精简重排注释宜与功能变更分开，否则影响增量阅读。

这套方式仍需继续实践，不宜立即转为强制流程。后续通用仓库入口的设计注释就再次出现主次不分、术语堆积，用户要求反思后才精简。这说明工具不能替代 AI 对信息价值和语言的判断。组织级协作约定尚未因此全面更新，Core 中的 agents/ 也尚未按前端经验整理。

## 5. 网站归属与通用入口

最初 Reader 是 website 的独立构建目标。讨论其是否应放入 admin、public 或独立域名时，用户进一步指出网站同时承担成品发布与内容展示两项职责。Reader 是软件成品，所阅读的仓库是内容；个人项目只是通用 Reader 的一种用途，不应内置个人项目列表或把整个软件、研究栏目替换为 Reader。

最终确认 public 的含义是所有可公开访问的页面和软件，而不是仅用于个人内容展示。保留写作、软件、研究、陈列室四个栏目：写作继续维护正式发表边界，软件与研究提供精选列表，Reader 是软件之一。其他项目可以提供“阅读源码”或“阅读项目”入口，直接打开对应公开仓库；软件成品、下载等入口不必经过 Reader。无需独立 Worker、域名、跨仓库组件包或新发布平台。

用户特别强调 URL 应与页面结构一致，因此 Reader 的正式路径不是与 software、research 并列的 /reader/，而是 /software/reader/。迁移 [f0e477b](https://github.com/annouimo-web/website/commit/f0e477bef3c0544c7dad1880cab412d8bbc3c226) 将前端归入 public 的软件栏目，取消独立构建目标，模拟预览由 preview 单独加载，复用实际界面。

内部 URL 则采用查询参数 repo、branch、commit、path，因为始终是同一阅读工作区，查询参数无需静态托管的深层路由回退。链接决定首次打开的对象，平时阅读不实时同步 URL；分享链接使用固定提交。用户进一步要求取消默认关注和 Website 特例：没有链接就恢复上次阅读，没有记录就显示空工作区，不向 GitHub 发请求；关注仅为方便发现与切换，并不是阅读的前提。

初次设计注释 [5302dbb](https://github.com/annouimo-web/website/commit/5302dbbd0c859e22617f9f75e79b7bfc680a6084) 冗长且重复，用户指出语言与重点不符合已认可的样板，精简为 [622335a](https://github.com/annouimo-web/website/commit/622335a84cd7614a5a3517b31b8f4fb5883d141e) 后实施 [702f82c](https://github.com/annouimo-web/website/commit/702f82c96b3311c7f4094a0dbee77eb847eda72a)。保留用户已有本地设置；手动打开和链接打开共用读取流程；直接打开默认分支和根目录，恢复时才用历史位置。指定版本不存在时报告错误；路径不存在时显示根目录并提示。分享链接不附带追踪分支，避免以后分支删除影响固定提交引用。当前仍用既有 Core 接口，没有新增服务器端请求层。

软件与研究的精选列表已经明确方向，但没有实施，具体名单、样式和访问入口还需确定。

## 6. 交接基线与验证

截至整理时（2026-12-10 07:43 后核对）：

- Website：feature/reader-git-panel 的功能提交为 702f82c，随后合入 dev 的 Gallery 维护成果，实际基线为 [f65eb4c](https://github.com/annouimo-web/website/commit/f65eb4ccee725c3adfab4254e76691377abd2e40)。[PR #11](https://github.com/annouimo-web/website/pull/11) 正向 dev 集成，核对时尚未合并；不要重复创建 PR 或绕过人工审核。dev、main 当时均为 556861d。
- Core：website 的 package.json 锁定 [1b00848](https://github.com/annouimo-web/reader/commit/1b00848fb5a88b9f1b9145bbc1d17d960e1262a5)（feature/git-history）；dev/core 当时为 a8349d0，不能把 feature 分支成果当作已合入 Core 主线。
- [最新 Website 预览工作流](https://github.com/annouimo-web/website/actions/runs/48432062084) 已成功；真实 Reader [预览入口](https://annouimo-web.github.io/website/public/software/reader/)，模拟 [Git 设计预览](https://annouimo-web.github.io/website/design/reader-git/)。所有 feature 分支与 dev 共用预览，实际内容须核对 [revision.txt](https://annouimo-web.github.io/website/revision.txt)。
- 最新浏览器回归测试及正式发布检查未在本次整理中重新执行或确认通过。已有相关测试代码不等于通过；用户对中间版本的体验认可也不能替代最终验证。

当前阅读入口：[前端目录](https://github.com/annouimo-web/website/tree/f65eb4ccee725c3adfab4254e76691377abd2e40/src/public/sections/software/reader)、[Core 入口](https://github.com/annouimo-web/reader/blob/1b00848fb5a88b9f1b9145bbc1d17d960e1262a5/src/index.ts)、[本仓库协作约定](../../AGENTS.md)。旧阶段记录保留原貌，其中独立 Reader 构建、默认阅读对象和旧预览路径等已不再是当前设计。

## 7. 后续方向

先核对最新分支及 PR，完成阶段集成与必要回归，尤其确认新用户无默认请求、直接打开与恢复未关注仓库、分支/提交/路径异常、分享链接、权限撤销、Git 比较及 Gallery 不受影响。生产发布仍需独立验证及人工批准。同步整理 Core 和组织级文档中的过时入口与架构说明，避免历史方案被误作要求。

再建设软件与研究精选列表，利用已实现的通用链接，不额外维护一套工程文档网站。匿名限额、实际高亮加载成本、更多语言的注释阅读、HTML 预览仍是按需评估的问题，不先扩大范围。

协作方式下一步应在正常建设中继续检验，而非立即引入约束系统或集中重写所有仓库。值得继续关注的是：哪些注释真正减少不确定性、实际改动是否容易审核、用户能否以低成本认识工程的行为；不要把注释数量或覆盖率当作目标。
