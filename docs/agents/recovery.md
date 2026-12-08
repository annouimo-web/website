# 旧成果恢复：来源与待整理事项

2026-12-08。阶段性自治工作材料，不是新产品规范。目的是避免遗漏旧成果；确认后的内容迁入真实代码、资源或必要正式文档，本清单随整理收敛，可在结束后删除。旧工程仍承担生产职责，不修改其配置。

## 已有正式基线

组织级总纲及协作约定在 [.github PR #3](https://github.com/annouimo-web/.github/pull/3)，Website 工程及预览在 [PR #1](https://github.com/annouimo-web/website/pull/1)。两者均已合入 main。不能以旧记录中的候选架构覆盖当前共识。

## 已定位的实际成果

| 范围 | 来源（固定提交） | 整理方向 |
| --- | --- | --- |
| 公共主题 | [legacy-home/design](https://github.com/annouimo-web/legacy-home/tree/dc1d3fcd7d2c9fa435c379f50fc1a5a775f6cada/design)；[设计规范](https://github.com/annouimo-web/legacy-home/blob/68f24c5e0d7270cb84d6898a1faa26539f4e87a5/docs/design-system.md) | tokens.css 是实际浅深色及字体来源；navigation.css 有顶栏、焦点及标题层级；旧配色和尺寸作为继承基线，不视为新站定稿。 |
| 旧标识与站点名称 | 同一 design 目录的 icons/、sites.json | 保留可找到的 SVG 原稿线索；旧 A 字母不是已选 A3。旧子域和 learn 入口不作为新站要求。 |
| 主页 | [legacy-home](https://github.com/annouimo-web/legacy-home/tree/68f24c5e0d7270cb84d6898a1faa26539f4e87a5) 的 content/_index.md、layouts/home.html | 个人介绍、项目精选、RSS；页面布局待新站实际审核。 |
| 博客与文章 | [legacy-publishing](https://github.com/annouimo-web/legacy-publishing/tree/92ec208c5ff7aea48900e4982b31a38572d6d6eb) 的 src/layouts/{Base,Archive,Article}.astro、src/pages/、src/styles/global.css、src/lib/ | 继承紧凑无摘要列表、最近六篇、分类与混合归档、顶部可展开目录、正文与公式/提示样式、RSS。六篇等具体值仅为旧实现；不默认固定新站导航。 |
| 写作发布 | 同一 publishing 提交的 scripts/import-writing.py、obsidian_links.py、remark-callouts.mjs；[writing](https://github.com/annouimo-web/writing/tree/62ddc3441d57e27a1c8c7159c1facc9f92db1a36) 的 .githooks/、scripts/ | 保留明确 publish: true 且非 draft、slug 检查、引用资源、Obsidian 转换等已有行为与代码；生产触发机制待定。公开仓库中的非发布内容并不因此保密。 |
| 陈列室公开页 | [shared-design](https://github.com/annouimo-web/legacy-gallery/tree/fbc58e4bac6e990ac79046fcbf550f548effe270) 的 src/pages/PublicHome.vue、src/components/SiteHeader.vue；[main](https://github.com/annouimo-web/legacy-gallery/tree/436a4e3e381ef98297d676a13c31baa3c6340c85) | 分类、进行中、短评、按年份归档、搜索及空/加载/错误状态；保留业务行为，不继承公开作品独立路由。 |
| 陈列室后台 | [admin-workflow](https://github.com/annouimo-web/legacy-gallery/tree/52e18f22ccf64ea8f338d95e594ad084196c6d1c) 与上面 main、shared-design | 后台有未合并变更；整理时对照作品详情、进度与元数据等工作流以及后端安全边界。未完成逐项差异审查，不能直接把任一分支当作最终版。 |
| 讲义 | [notes/main](https://github.com/annouimo-web/notes/tree/6663ae65b38801c4d8668214e37f3ecdf1f3bbf0)、[导数修订](https://github.com/annouimo-web/notes/tree/6f1ea3627f85074c02824fe824775b2f8d070810)、[研究记录](https://github.com/annouimo-web/notes/tree/f0688fef60ad0097198132b68f2924cac139097b/docs/agent) | 保留正文、数学推理、图解、交互及测试；[经人工确认的学习与讲义制作原则](https://github.com/annouimo-web/notes/blob/6663ae65b38801c4d8668214e37f3ecdf1f3bbf0/docs/learning-principles.md) 不应随框架废弃。具体迁移与 Reader 展示待议。 |

## 未恢复或需核实

- A3「循生」概念图由用户重新提供；已根据右侧推荐图形复绘 SVG，并保留 A3 区域的栅格参考。完整概念图暂未写入 Git，SVG 仍需视觉确认。
- 旧工程其他非主分支已列出，尚未完成全量差异审查；特别注意 publishing 的导数预览与 review 分支、gallery 的后台和 shared-design 分支、notes 的各讲义预览与草稿。不能直接删除或归档。
- 旧产品设计中的明确人工确认与实际实现需继续区分；不能把候选方案写为要求。
- 公共视觉与 Markdown 渲染基础已通过 PR #2 合入 main。主页以新分类重做，真实主页与临时栏目入口已建立；写作阶段建立共享 Page / Heading / Article 组件与完整归档、分类、阅读页面；已接入 writing/main 的公开文章，复用旧导入及 Obsidian 转换逻辑，恢复 RSS，构建自动记录源码与内容提交。旧写作发布工作流已停用，Cloudflare 生产触发仍是计划。

## 当前整理顺序（待共同确认）

公共视觉及主页已建立；源码按 pages / sections / shared 组织，工程级自治文档归 docs/agents/，独立设计预览在 /design/。一级栏目暂为写作、软件、研究、陈列室，讲义不再单列，旧成果可按价值归入项目或文章，也可归档。下一步逐栏目讨论与恢复：审核写作真实内容、软件、研究（按需接入 Reader）、陈列室（公开页及已有后台/API）。最后核实发布与生产切换、旧工程归档。不要照搬原有站点结构，不提前建设无实际需求的功能。
