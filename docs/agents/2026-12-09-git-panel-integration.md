# Git 面板真实数据接入

2026-12-09：在已认可的预览基础上接入真实 Reader。Core 固定在 [09d217a](https://github.com/annouimo-web/reader/commit/09d217ac9fb351d9e5d26036b7da6e82687176d7)，保留父提交关系、时间与作者，历史缓存采用 v2 键。没有新增 GitHub API 端点。

真实入口仍为 reader/；reader/git-preview/ 保留模拟数据用于设计参照。二者共用提交图拓扑布局与目录比较转换。Git 面板打开才加载近期提交，初始包含追踪分支和默认分支（必要时补当前阅读提交）；切换追踪分支不替换阅读快照，加载更多按当前来源分页。所有记录按 SHA 去重；缺失的父节点显示截断边，不猜测历史。单击选中不会请求文件或目录。

比较基准按仓库与追踪分支本地保存，比较对象固定为两个 SHA，临时比较不修改保存的基准。目录显示两版本路径的并集，删除文件从旧 Snapshot 读取；遇目录被文件替换的极端情形，旧子项不挂在当前文件下。正文按需计算差异，不创建审核状态。完整图布局与真实数据交互加入原浏览器测试，仍只读取公开仓库。

本轮仅在 website 的 feature/reader-git-panel 和 Reader 的 feature/git-history 分支开发，不直接合入 dev、dev/core 或 main。预览依然共用仓库既有 GitHub Pages 地址；必须核对 revision.txt 与分支提交，CI 结果与真实线上体验以实际验证为准。
