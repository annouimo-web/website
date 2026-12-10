// # 源码阅读
// 注释和代码交替排列，读者可以只读说明，也可以随时展开对应代码。
import { compareLines } from './reading';
import { highlightSource } from './highlight';
import { markdown } from './markdown';

// ## 打开文件
// 先显示源码，再等待高亮和注释识别，避免让读者面对空白页面。
export function mountSourceReview(element: HTMLElement, after: string, language: string, before?: string) {
  const comparing = before !== undefined;
  const rows = rowsFor(after, before);
  const host = document.createElement('div');
  element.replaceChildren(host);
  const button = element.closest('[data-reading]')?.querySelector<HTMLButtonElement>('[data-review-mode]');
  let oldColors: Colored, newColors: Colored;
  let raw = false;
  let documentView: HTMLElement | undefined;
  // 注释模式与原始代码模式共用同一份内容，切换时不重新请求仓库。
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
    // 高亮失败或没有可用注释时，保留原始代码。
    if (supportsReview(language) && (!before || oldColors) && (!after || newColors)) {
      documentView = commentDocument(rows, oldColors, newColors, comparing);
    }
    draw();
  }).catch(() => {});
}

// ## 按行比较
// 记录每行在新旧文件中的位置，后面可以直接取出对应的高亮结果。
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

// ## 显示代码
// 增删背景不改变语法颜色。如果高亮文字与原文不同，就直接显示原文。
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

// ## 提取注释
// 目前只支持 TS、JS、Astro 和 CSS，仅识别独占一行的注释。
export function supportsReview(language: string) {
  return ['ts','tsx','mts','cts','js','jsx','mjs','cjs','astro','css','typescript','javascript'].includes(language);
}

// 去掉注释符号，留下实际的说明文字。
function commentText(text: string) {
  const line = text.replace(/\r?\n$/, '').trimStart();
  return line.replace(/^(?:\*\/|-->)\s*$/, '')
    .replace(/^(?:\/\/|\/\*+|<!--|\*)[ \t]?/, '')
    .replace(/[ \t]*(?:\*\/|-->)[ \t]*$/, '');
}

// ## 渲染注释
// 复用 Markdown 渲染器，主要用于标题、加粗和自然段。
function renderComments(rows: Row[], comparing: boolean) {
  const prose = document.createElement('div');
  prose.className = 'reader-comment-prose prose';
  // 普通阅读按连续注释渲染；有变化时按连续同类行渲染，不分析 Markdown 结构。
  const groups: Row[][] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last && (!comparing || last[0].kind === row.kind)) last.push(row);
    else groups.push([row]);
  }
  // 去掉公共缩进，保留段落空行与相对缩进。
  const texts = rows.map(row => commentText(row.text));
  const indents = texts.filter(text => text.trim()).map(text => text.match(/^[ \t]*/)?.[0].length ?? 0);
  const indent = indents.length ? Math.min(...indents) : 0;
  let offset = 0;
  for (const group of groups) {
    const lines = texts.slice(offset, offset + group.length).map(text => text.slice(indent));
    offset += group.length;
    const part = document.createElement('div');
    part.className = 'reader-comment-part' + (group[0].kind === 'same' ? '' : ' reader-comment-line is-' + group[0].kind);
    part.innerHTML = markdown.render(lines.join('\n'));
    // 此处只需要基本文字排版。图片不加载；链接保留文字，不允许相对路径跳出 Reader。
    for (const img of part.querySelectorAll('img')) img.replaceWith(document.createTextNode(img.alt));
    for (const link of part.querySelectorAll('a')) link.replaceWith(...link.childNodes);
    if (part.childNodes.length) prose.append(part);
    else if (group[0].kind !== 'same') { part.textContent = ' '; prose.append(part); }
  }
  return prose;
}

// ## 关联注释与代码
// 一段连续的注释对应下一段注释之前的代码，不分析函数或类的嵌套关系。
// 整个文件没有注释时，直接显示源码。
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
    // 空白行不单独生成可折叠代码；真实源码仍原样保留在原始模式中。
    const hasCode = code.some(row => row.text.trim() || row.kind !== 'same');
    const prose = renderComments(comments, comparing);
    const hasText = !!prose.textContent?.trim() || !!prose.querySelector('hr');
    if (!hasCode && !hasText) continue;
    const section = document.createElement('section');
    section.className = 'reader-comment-section';
    // ## 折叠代码
    // 默认只在正文左侧显示箭头，正文仍可以正常选择和复制。
    if (hasCode) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'reader-code-toggle';
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', '展开源码');
      toggle.title = '展开源码';
      // 代码有变化时用箭头颜色提示；注释差异已经按行着色。
      if (code.some(row => row.kind !== 'same')) toggle.classList.add('has-code-change');
      const arrow = document.createElement('span');
      arrow.className = 'reader-code-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      toggle.append(arrow);
      const block = codeBlock(code, before, after, comparing);
      block.hidden = true;
      toggle.onclick = () => {
        block.hidden = !block.hidden;
        toggle.setAttribute('aria-expanded', String(!block.hidden));
        toggle.setAttribute('aria-label', block.hidden ? '展开源码' : '折叠源码');
        toggle.title = block.hidden ? '展开源码' : '折叠源码';
      };
      section.append(toggle);
      // 文件开头没有说明的代码，使用一个弱化的“源码”入口。
      if (!hasText) {
        prose.classList.add('reader-unannotated');
        prose.textContent = '源码';
      }
      section.append(prose, block);
    } else section.append(prose);
    article.append(section);
  }
  return article;
}
