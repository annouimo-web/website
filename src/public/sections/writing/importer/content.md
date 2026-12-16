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

行内公式用 `$...# 内容导入约定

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
；块级公式的起止 `$` 必须各自独占一行，公式内容写在两者之间。静态页面的数学渲染错误会直接使构建失败，不以错误文本代替公式继续发布。

两种来源都支持 `![演示](assets/demo.html)`。完整 HTML 文档的 head 自动接入公共主题、控件和嵌入基础样式。建议一个文章目录容纳正文及 assets/，HTML 及其 JS、CSS、数据放在同一资源目录，构建保留该目录内相对路径；单独放在正文旁的 HTML 应自包含。图片资源按来源、分类、文章及相对路径组织。主题使用 --ann-* 变量；body 不使用固定视口高度，以便外层自动调整高度。

构建默认读取 `writing,notes` 的 main，可通过 `WEBSITE_CONTENT_SOURCES`（逗号分隔仓库名）选择内容源。开发联调可使用 `WEBSITE_WRITING_REF` 等指定候选分支，或 `WEBSITE_WRITING_SOURCE` 等指向干净的本地 Git checkout。构建信息记录实际读取的 Git 提交。
