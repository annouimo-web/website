import { test } from 'node:test';
import assert from 'node:assert/strict';
// 使用当前 Astro Markdown 已锁定的解析链验证实际 HTML，不新增运行时依赖。
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import remarkWorkReference from './remark-work-reference.mjs';

async function render(markdown, enabled = true) {
  const processor = unified().use(remarkParse);
  if (enabled) processor.use(remarkWorkReference);
  return String(await processor.use(remarkRehype).use(rehypeStringify).process(markdown));
}

test('作品引用保留列表、分类、加粗及原始顺序', async () => {
  const html = await render('## 教育\n\n1. **{{work:123}}**\n2. {{work:book-456}}：说明');
  assert.match(html, /<h2>教育<\/h2>/);
  assert.match(html, /<li><strong><span data-work-id="123"><\/span><\/strong><\/li>/);
  assert.match(html, /<li><span data-work-id="book-456"><\/span>：说明<\/li>/);
});

test('一段文字可有多个引用；标记以外的文字不变', async () => {
  const html = await render('前 {{work:one}} 中 {{work:two}} 后');
  assert.equal(html, '<p>前 <span data-work-id="one"></span> 中 <span data-work-id="two"></span> 后</p>');
});

test('行内代码与代码块中的标记保持原样', async () => {
  const html = await render('`{{work:123}}`\n\n~~~md\n{{work:456}}\n~~~');
  assert.match(html, /<code>\{\{work:123\}\}<\/code>/);
  assert.match(html, /<code class="language-md">\{\{work:456\}\}/);
  assert.doesNotMatch(html, /data-work-id/);
});

test('根源文本区分转义和同段中的真实引用；历史 ID 由 HTML 序列化安全编码', async () => {
  const html = await render('\\{{work:one}} {{work:one}} {{work:}} {{work:a b}} {{work:a"onclick="evil}}');
  assert.match(html, /<p>\{\{work:one\}\} <span data-work-id="one"><\/span>/);
  assert.match(html, /\{\{work:\}\}/);
  assert.match(html, /data-work-id="a b"/);
  assert.match(html, /data-work-id="a&#x22;onclick=&#x22;evil"/);
});

test('没有启用扩展时，普通 Markdown 及标记均保持原语义', async () => {
  const source = '# 标题\n\n**强调** 与 [链接](https://example.com)';
  assert.equal(await render(source), await render(source, false));
  assert.equal(await render('**{{work:123}}**', false), '<p><strong>{{work:123}}</strong></p>');
});
