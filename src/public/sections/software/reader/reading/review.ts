// 打开文件时先显示源码，完成高亮和注释识别后，再切换到注释阅读。
// 如果某个非空版本的高亮失败，或没有可提取的注释，就保留原始代码。
// 两种阅读方式共用已经读取的内容和高亮结果，切换时不用再请求仓库。
import { compareLines } from './reading';
import { highlightSource } from './highlight';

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
    if (supportsReview(language) && (!before || oldColors) && (!after || newColors)) {
      documentView = commentDocument(rows, oldColors, newColors, comparing);
    }
    draw();
  }).catch(() => {});
}

// 比较时根据行差异，分别从修改前后的完整文件中取出已经高亮的代码。
// 增删标记不改变语法颜色；如果高亮后的文字与原文不一致，就显示原文。
type Row = { text: string; kind: 'same' | 'added' | 'removed'; old?: number; next?: number };
type Colored = Awaited<ReturnType<typeof highlightSource>>;

function rowsFor(after: string, before?: string): Row[] {
  const lines = (text: string) => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  if (before === undefined) return lines(after).map((text, next) => ({ text, next, kind: 'same' }));
  let old = 0, next = 0;
  return compareLines(before, after).flatMap(part => lines(part.value).map(text => ({
    text, kind: part.added ? 'added' as const : part.removed ? 'removed' as const : 'same' as const,
    old: part.added ? undefined : old++, next: part.removed ? undefined : next++,
  })));
}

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

// 目前只支持 TS、JS、Astro 和 CSS，只提取独占一行的注释。
// 去掉注释符号和公共缩进，保留段落空行与相对缩进。
export function supportsReview(language: string) {
  return ['ts','tsx','mts','cts','js','jsx','mjs','cjs','astro','css','typescript','javascript'].includes(language);
}

function commentText(text: string) {
  const line = text.replace(/\r?\n$/, '');
  const indent = line.match(/^\s*/)?.[0] ?? '';
  return indent + line.trimStart().replace(/^(?:\*\/|-->)\s*$/, '').replace(/^(?:\/\/|\/\*+|<!--|\*+)[ \t]?/, '')
    .replace(/[ \t]*(?:\*\/|-->)[ \t]*$/, '');
}

// 一段连续的注释对应它之后、下一段注释之前的代码，不考虑函数和类的嵌套关系。
// ## 注释与代码
//
// 注释复用现有 Markdown 渲染器和正文样式，主要用于标题、加粗和简单段落。
// 代码默认折叠，点击正文左侧的小箭头展开；不把正文当作按钮。
// 文件开头没有注释的代码用弱化的“源码”入口，整个文件没有注释则直接显示代码。
//
// 比较仍按源码行进行：注释增删保留背景色，代码变化通过箭头颜色提示。
// 不为复杂 Markdown 结构另建比较算法；原始代码始终保留精确差异。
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
