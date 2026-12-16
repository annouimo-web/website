# 内容导入约定

Writing 与 Notes 使用同一份格式约定、同一导入器。仓库根目录 publishing.toml 定义分类与文章：

```toml
version = 1
[categories]
"研究" = "research"
[articles."研究/示例/示例.md"]
slug = "example"
date = 2026-12-16
```

只扫描 `[categories]` 声明的一级目录；目录内非隐藏 Markdown 与 `[articles]` 一一对应。未声明目录（如 records/、docs/、tests/）与根目录说明不参与发表，且不得登记为文章。一级目录决定分类，Markdown 文件名决定标题。同名且同 slug 的分类跨来源合并；同名异 slug、同 slug 异名、重复文章 URL 均报错。来源由导入器确定，不由原稿填写；用于内部资源组织与版本追踪，不用于公开文章的创作方式标签。Writing 与 Notes 的文章均可能使用 AI 辅助创作，公开列表和详情采用相同的元数据显示规则。已有 Markdown 与 Obsidian 链接规则在各自仓库内解析。

行内公式用 `$...$`；块级公式的起止 `$$` 必须各自独占一行，公式内容写在两者之间。静态页面的数学渲染错误会直接使构建失败，不以错误文本代替公式继续发布。

两种来源都支持 `![图示](assets/figure.svg)` 与 `![演示](assets/demo.html)`。SVG 与 HTML 正文、CSS 在构建时嵌入文章，以声明式 Shadow DOM 隔离样式和局部 ID；普通位图仍为图片资源。HTML 使用普通 head/body、局部 CSS、body 末尾的本地外部 JavaScript module；脚本通过原生自定义元素或其他局部根节点操作自身 DOM，不依赖全局 document 查询。构建将 :root、body 等简单文档选择器映射到 :host；CSS 使用本地资源，不使用 @import。HTML、CSS、JS 和数据放在文章自己的 assets/ 中，保留相对资源路径。主题使用 --ann-* 变量。源文件可以独立打开，发布页面无 iframe，不提供 JavaScript 安全沙箱，仅接受可信内容。

构建默认读取 `writing,notes` 的 main，可通过 `WEBSITE_CONTENT_SOURCES`（逗号分隔仓库名）选择内容源。开发联调可使用 `WEBSITE_WRITING_REF` 等指定候选分支，或 `WEBSITE_WRITING_SOURCE` 等指向干净的本地 Git checkout。构建信息记录实际读取的 Git 提交。
