import { fromMarkdown } from 'mdast-util-from-markdown';
import { referenceText } from './reference-text.mjs';

type MarkdownNode = {
  type: string; value?: string; depth?: number; ordered?: boolean; start?: number | null;
  identifier?: string; url?: string; alt?: string; children?: MarkdownNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};

export function renderCollectionMarkdown(source: string, root: HTMLElement, reference: (id: string) => Node, links = false) {
  const ast = fromMarkdown(source) as MarkdownNode;
  const definitions = new Map(ast.children?.filter(node => node.type === 'definition').map(node => [node.identifier, node.url]));
  const tags: Record<string, string> = {
    paragraph: 'p', strong: 'strong', emphasis: 'em', listItem: 'li', blockquote: 'blockquote',
    thematicBreak: 'hr', break: 'br', link: 'span', linkReference: 'span',
  };
  function visit(node: MarkdownNode, parent: HTMLElement) {
    if (node.type === 'text') {
      for (const piece of referenceText(source, node)) {
        parent.append('id' in piece ? reference(piece.id) : document.createTextNode(piece.text));
      }
      return;
    }
    if (node.type === 'definition') return;
    if (node.type === 'code' || node.type === 'inlineCode') {
      const code = document.createElement('code');
      code.textContent = node.value ?? '';
      if (node.type === 'code') {
        const pre = document.createElement('pre'); pre.append(code); parent.append(pre);
      } else parent.append(code);
      return;
    }
    if (node.type === 'html' || node.type === 'image' || node.type === 'imageReference') {
      parent.append(document.createTextNode(node.value ?? node.alt ?? ''));
      return;
    }
    let tag = node.type === 'heading' ? 'h' + Math.min(6, Math.max(2, node.depth ?? 2)) :
      node.type === 'list' ? node.ordered ? 'ol' : 'ul' : tags[node.type];
    let href: URL | undefined;
    if (links && (node.type === 'link' || node.type === 'linkReference')) {
      const target = node.url ?? definitions.get(node.identifier);
      try {
        if (target) {
          const parsed = new URL(target, location.href);
          if (['http:', 'https:', 'mailto:'].includes(parsed.protocol)) { href = parsed; tag = 'a'; }
        }
      } catch { /* Invalid link targets stay inert. */ }
    }
    const target = tag ? document.createElement(tag) : parent;
    if (href) target.setAttribute('href', href.href);
    if (node.type === 'list' && node.ordered && node.start != null) target.setAttribute('start', String(node.start));
    // Avoid nested anchors if Markdown already supplies a link around a work marker.
    if (href) target.setAttribute('data-markdown-link', '');
    for (const child of node.children ?? []) visit(child, target);
    if (target !== parent) parent.append(target);
  }
  visit(ast, root);
}
