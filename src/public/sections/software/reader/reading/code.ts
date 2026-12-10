import { compareLines } from './content';
import { highlightSource } from './highlight';

export function mountCode(element: HTMLElement, after: string, language: string, before?: string) {
  const comparing = before !== undefined;
  const rows = rowsFor(after, before);
  const host = document.createElement('div');
  element.replaceChildren(host);
  host.append(codeBlock(rows, undefined, undefined, comparing));
  void Promise.all([
    before === undefined ? undefined : highlightSource(before, language),
    highlightSource(after, language),
  ]).then(([oldColors, newColors]) => {
    if (host.isConnected && (oldColors || newColors))
      host.replaceChildren(codeBlock(rows, oldColors, newColors, comparing));
  }).catch(() => {});
}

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
    line.className = 'reader-code-line' + (row.kind === 'same' ? '' : ' is-' + row.kind);
    const number=document.createElement('span');number.className='reader-line-number';number.dataset.line=String((row.next??row.old??0)+1);number.setAttribute('aria-hidden','true');line.append(number);
    if (comparing) {
      const sign = document.createElement('span');
      sign.className = 'reader-diff-sign';
      sign.dataset.sign = row.kind === 'added' ? '+' : row.kind === 'removed' ? '−' : '';sign.setAttribute('aria-hidden','true');
      line.append(sign);
    }
    const content = document.createElement('span');content.className='reader-line-text';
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

