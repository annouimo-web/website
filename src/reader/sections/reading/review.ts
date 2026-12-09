// 只读呈现同一份源码及行差异；不修改文件，不生成额外的设计文档。
import { compareLines } from './reading';
import { highlightSource } from './highlight';

type Row = { text: string; kind: 'same' | 'added' | 'removed'; old?: number; next?: number };
type Colored = Awaited<ReturnType<typeof highlightSource>>;

// 按原始行建立比较视图，保留空行、换行与两版本各自的行索引。
function rowsFor(after: string, before?: string): Row[] {
  const lines = (text: string) => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  if (before === undefined) return lines(after).map((text, next) => ({ text, next, kind: 'same' }));
  let old = 0, next = 0;
  return compareLines(before, after).flatMap(part => lines(part.value).map(text => ({
    text, kind: part.added ? 'added' as const : part.removed ? 'removed' as const : 'same' as const,
    old: part.added ? undefined : old++, next: part.removed ? undefined : next++,
  })));
}

// 初版仅分离 TS、JS、Astro、CSS 的完整注释行；其它语言继续原始阅读。
export function supportsReview(language: string) {
  return ['ts','tsx','mts','cts','js','jsx','mjs','cjs','astro','css','typescript','javascript'].includes(language);
}

// 注释定界符只从已被语法识别为注释的行移除；保留原有缩进与段落。
function commentText(text: string) {
  const line = text.replace(/\r?\n$/, '');
  const indent = line.match(/^\s*/)?.[0] ?? '';
  return indent + line.trimStart().replace(/^(?:\*\/|-->)\s*$/, '').replace(/^(?:\/\/|\/\*+|<!--|\*+)[ \t]?/, '')
    .replace(/[ \t]*(?:\*\/|-->)[ \t]*$/, '');
}

// 展开区使用完整版本的着色节点；若行不匹配则使用原始文本。
// 增删标记与正文分开，不覆盖语法颜色；原有行序不变。
function codeBlock(rows: Row[], before: Colored, after: Colored, comparing: boolean) {
  const pre = document.createElement('pre');
  pre.className = comparing ? 'reader-diff' : 'reader-code';
  if (before || after) pre.classList.add('shiki');
  const code = document.createElement('code');
  pre.append(code);
  for (const row of rows) {
    const line = document.createElement('span');
    line.className = 'reader-review-line' + (row.kind === 'same' ? '' : ' is-' + row.kind);
    if (comparing) {
      const sign = document.createElement('span');
      sign.className = 'reader-diff-sign';
      sign.textContent = row.kind === 'added' ? '+ ' : row.kind === 'removed' ? '− ' : '  ';
      line.append(sign);
    }
    const content = document.createElement('span');
    const colored = row.kind === 'removed' ? before?.lines[row.old!] : after?.lines[row.next!];
    const text = row.text.replace(/\r?\n$/, '');
    if (colored && colored.textContent === text) content.append(...Array.from(colored.childNodes, node => node.cloneNode(true)));
    else content.textContent = text;
    line.append(content);
    code.append(line);
    if (row.text.endsWith('\n')) code.append('\n');
  }
  return pre;
}

// 初版按相邻完整注释行和随后的代码段顺序关联，不推测语法树层级。
// 代码变更而注释未变时标记该段；缺少前置注释的代码也有折叠入口。
function commentDocument(rows: Row[], before: Colored, after: Colored, comparing: boolean) {
  const isComment = (row: Row) => row.kind === 'removed'
    ? before?.commentLines.has(row.old!) : after?.commentLines.has(row.next!);
  if (!rows.some(isComment)) return;
  const article = document.createElement('div');
  article.className = 'reader-comment-document';
  for (let i = 0; i < rows.length;) {
    const comments: Row[] = [], code: Row[] = [];
    while (i < rows.length && isComment(rows[i])) comments.push(rows[i++]);
    while (i < rows.length && !isComment(rows[i])) code.push(rows[i++]);
    const section = document.createElement('section');
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    if (code.some(row => row.kind !== 'same') && !comments.some(row => row.kind !== 'same')) summary.classList.add('has-code-change');
    if (!comments.length) {
      summary.classList.add('reader-unannotated');
      summary.textContent = '未注释的源码';
    } else {
      for (const row of comments) {
        const line = document.createElement('span');
        line.className = 'reader-comment-line' + (row.kind === 'same' ? '' : ' is-' + row.kind);
        const text = commentText(row.text);
        line.textContent = text.trim() ? text : (row.kind !== 'same' ? ' ' : '');
        summary.append(line);
      }
    }
    // 注释自身是原生键盘可访问的展开入口；没有代码的注释不提供空折叠。
    if (code.length) {
      details.append(summary, codeBlock(code, before, after, comparing));
      section.append(details);
    } else {
      const paragraph = document.createElement('div');
      paragraph.className = summary.className;
      paragraph.append(...summary.childNodes);
      section.append(paragraph);
    }
    article.append(section);
  }
  return article;
}

// 原文先显示；完整高亮完成后替换同一阅读区域。
// 仅有可靠注释才启用分离视图；切换文件后不安装过期结果。
// 两种模式共用本次读取和高亮结果，切换不再请求仓库。
export function mountSourceReview(element: HTMLElement, after: string, language: string, before?: string) {
  const comparing = before !== undefined;
  const rows = rowsFor(after, before);
  const host = document.createElement('div');
  element.replaceChildren(host);
  const button = element.closest('[data-reading]')?.querySelector<HTMLButtonElement>('[data-review-mode]');
  let oldColors: Colored, newColors: Colored;
  let raw = false;
  let documentView: HTMLElement | undefined;
  const draw = () => {
    host.replaceChildren(!raw && documentView ? documentView : codeBlock(rows, oldColors, newColors, comparing));
    if (button) {
      button.hidden = !documentView;
      button.textContent = raw ? '注释' : '原始代码';
    }
  };
  draw();
  if (button) button.onclick = () => { raw = !raw; draw(); };
  void Promise.all([
    before === undefined ? undefined : highlightSource(before, language, supportsReview(language)),
    highlightSource(after, language, supportsReview(language)),
  ]).then(([oldResult, newResult]) => {
    if (!host.isConnected) return;
    oldColors = oldResult; newColors = newResult;
    // 任一非空版本缺少可靠语法结果时，不对比较内容做部分分离。
    if (supportsReview(language) && (!before || oldColors) && (!after || newColors)) {
      documentView = commentDocument(rows, oldColors, newColors, comparing);
    }
    draw();
  }).catch(() => {});
}
