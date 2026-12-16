import test from 'node:test';
import assert from 'node:assert/strict';
import rehypeKatex from 'rehype-katex';
import rehypeStrictMath from './rehype-strict-math.mjs';

// Exercise the actual renderer and its VFile diagnostics, not a mocked error.
import { VFile } from 'vfile';

function render(value, display = true) {
  const place = { start: { line: 3, column: 1 }, end: { line: 5, column: 3 } };
  const code = { type: 'element', tagName: 'code',
    properties: { className: ['language-math', display ? 'math-display' : 'math-inline'] },
    children: [{ type: 'text', value }], position: place };
  const tree = { type: 'root', children: [display ?
    { type: 'element', tagName: 'pre', properties: {}, children: [code], position: place } : code] };
  const file = new VFile({ path: 'example.md' });
  rehypeKatex()(tree, file);
  rehypeStrictMath()(tree, file);
  return JSON.stringify(tree);
}

test('valid inline and display math are accepted', () => {
  assert.match(render('f(x)=x^2', false), /"katex"/);
  assert.match(render('x^2'), /katex-display/);
});

test('multiline array renders without an error', () => {
  const formula = String.raw`\begin{array}{c|c|c|c}
x & (-\infty,0) & 0 & (0,+\infty) \\ \hline
f'(x) & - & 0 & + \\ \hline
f(x) & \searrow & \text{极小} & \nearrow
\end{array}`;
  assert.match(render(formula), /katex-display/);
});

test('renderer recovery becomes a fatal diagnostic with source position', () => {
  assert.throws(() => render(String.raw`\end{array}`), error => {
    assert.equal(error.fatal, true);
    assert.equal(error.source, 'strict-math');
    assert.equal(error.ruleId, 'render-failed');
    assert.equal(error.file, 'example.md');
    assert.equal(error.line, 3);
    assert.match(error.message, /KaTeX/);
    return true;
  });
});

test('error elements fail even without a renderer diagnostic', () => {
  const tree = { type: 'root', children: [
    { type: 'element', tagName: 'span', properties: { className: ['katex-error'] }, children: [] }
  ] };
  assert.throws(() => rehypeStrictMath()(tree, new VFile({ path: 'example.md' })), /KaTeX generated error output/);
});

test('Markdown parsing keeps a multiline array separate from the next paragraph', async () => {
  const [{ unified }, { default: remarkParse }, { default: remarkMath }, { default: remarkRehype }] =
    await Promise.all([import('unified'), import('remark-parse'), import('remark-math'), import('remark-rehype')]);
  const processor = unified().use(remarkParse).use(remarkMath).use(remarkRehype)
    .use(rehypeKatex).use(rehypeStrictMath);
  const formula = String.raw`\begin{array}{c|c}
x & 0 \\ \hline
f'(x) & 0
\end{array}`;
  const markdown = ['$$', formula, '$$', '', 'Following paragraph: $f(x)$'].join('\n');
  const file = new VFile({ path: 'array.md', value: markdown });
  const tree = await processor.run(processor.parse(file), file);
  assert.match(JSON.stringify(tree), /katex-display/);
  const paragraph = tree.children.find(node => node.type === 'element' && node.tagName === 'p');
  assert.ok(paragraph);
  assert.match(JSON.stringify(paragraph), /Following paragraph/);
  const broken = new VFile({ path: 'broken.md', value: ['$$' + formula.split('\n')[0], ...formula.split('\n').slice(1, -1), '\\end{array}$$', '', 'Following paragraph'].join('\n') });
  await assert.rejects(processor.run(processor.parse(broken), broken), error => error.fatal === true && error.source === 'strict-math');
});
