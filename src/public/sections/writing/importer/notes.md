# Notes 接入

Notes 以 AI 为主建设，人参与讨论与审阅；和 Writing 一起呈现在「写作」。正式构建读取 notes/main，预览可通过 WEBSITE_NOTES_SOURCE 指向干净的本地 Git checkout。

内容以主题目录组织。根 publishing.toml 如下：

```toml
version = 1
[notes.uniform-continuity]
title = "如何理解一致连续"
date = 2026-11-22
```

正文为 uniform-continuity/index.md，配套文件位于 uniform-continuity/assets/。引用 `![演示](assets/demo.html)` 生成 iframe，普通图片仍是图片。HTML 使用完整文档（head、body），可自由引用同目录资源；构建保持目录结构，并在 head 前部接入公共主题和控件样式。组件使用 --ann-* CSS 变量；不要设置 body 的固定视口高度或 100vh，以便外层按内容增减高度。Canvas/WebGL 自行重绘主题变化。普通 Markdown 读者可直接打开资源。

样例只用于开发预览，不进入生产。旧 notes/main 迁移完成后删除临时旧格式判断和样例导入分支；样例可以保留作为测试资料。
