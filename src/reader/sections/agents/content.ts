import { resolvePath, type FileChange, type Snapshot } from '@annouimo-web/reader';
import MarkdownIt from 'markdown-it';
import { katex } from '@mdit/plugin-katex';
import { diffLines } from 'diff';
import highlight from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import python from 'highlight.js/lib/languages/python';
import json from 'highlight.js/lib/languages/json';
import bash from 'highlight.js/lib/languages/bash';
import markdownLanguage from 'highlight.js/lib/languages/markdown';

const languages = { javascript, typescript, xml, css, python, json, bash, markdown: markdownLanguage };
for (const [name, language] of Object.entries(languages)) highlight.registerLanguage(name, language);

const textLimit = 512 * 1024;
const diffLimit = 256 * 1024;
const imageTypes: Record<string, string> = {
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon',
};
const extension = (path: string) => path.split('/').at(-1)?.split('.').at(-1)?.toLowerCase() ?? '';
const markdownPath = (path: string) => ['md', 'markdown'].includes(extension(path));
const languageFor: Record<string, string> = { js:'javascript',mjs:'javascript',cjs:'javascript',ts:'typescript',tsx:'typescript',jsx:'javascript',astro:'xml',html:'xml',py:'python',sh:'bash',md:'markdown' };
const highlightText = (text: string, language: string) =>
  text.length < 100_000 && highlight.getLanguage(language)
    ? highlight.highlight(text, { language, ignoreIllegals: true }).value
    : '';
const markdown = new MarkdownIt({ html: false, highlight: highlightText })
  .use(katex, { trust: false, throwOnError: false, strict: 'ignore', maxExpand: 500, maxSize: 20 });

// Give the browser no image URL until we have read bytes from the fixed snapshot.
markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const token = tokens[index];
  const path = String(token.attrGet('src') ?? '');
  const alt = renderer.renderInlineAsText(token.children ?? [], options, env);
  return '<img data-resource="' + markdown.utils.escapeHtml(path) + '" alt="' + markdown.utils.escapeHtml(alt) + '">';
};

export function githubUrl(snapshot: Snapshot, path = '', tree = false) {
  return 'https://github.com/' + snapshot.repository + '/' + (tree || !path ? 'tree' : 'blob') + '/' +
    snapshot.commit + (path ? '/' + path.split('/').map(encodeURIComponent).join('/') : '');
}

function readText(bytes: Uint8Array) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (text.includes('\0')) throw new Error('无法将此文件显示为文本');
  return text;
}

export function fileKind(path: string) {
  return imageTypes[extension(path)] ? 'image' : markdownPath(path) ? 'markdown' : 'text';
}

export class FileView {
  private generation = 0;
  private urls: string[] = [];
  private headings = new Map<string, HTMLElement>();

  constructor(private readonly element: HTMLElement, private readonly follow: (path: string, anchor?: string) => boolean) {}

  clear() {
    this.generation++;
    this.imageObserver?.disconnect();
    this.element.replaceChildren();
    this.headings.clear();
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls = [];
  }

  async show(snapshot: Snapshot, path: string, source: boolean, comparison?: { baseline: Snapshot; change: FileChange }, anchor?: string) {
    this.clear();
    this.element.scrollTop = 0;
    const generation = this.generation;
    this.element.textContent = '正在读取…';
    try {
      if (comparison) {
        const { baseline, change } = comparison;
        const read = async (version: Snapshot, type?: string) => {
          if (!type) return '';
          if (type !== 'blob') throw new Error('对象类型不支持文本差异');
          return readText(await version.readFile(path, diffLimit));
        };
        const [before, after] = await Promise.all([read(baseline, change.before?.type), read(snapshot, change.after?.type)]);
        if (generation !== this.generation) return;
        const parts = diffLines(before, after, { timeout: 250 });
        if (!parts) throw new Error('差异过大');
        const pre = document.createElement('pre');
        pre.className = 'reader-diff';
        for (const part of parts) {
          const span = document.createElement('span');
          span.className = part.added ? 'is-added' : part.removed ? 'is-removed' : '';
          const sign = part.added ? '+' : part.removed ? '−' : ' ';
          span.textContent = part.value.replace(/^([^\n]|\n)/gm, match => sign + ' ' + match);
          pre.append(span);
        }
        if (!parts.some(part => part.added || part.removed)) pre.textContent = '正文相同。对象模式或类型有变化。';
        this.element.replaceChildren(pre);
        return;
      }

      const kind = fileKind(path);
      if (extension(path) === 'pdf') throw new Error('此文件类型请在 GitHub 阅读');
      const bytes = await snapshot.readFile(path, kind === 'image' ? undefined : textLimit);
      if (generation !== this.generation) return;
      this.element.replaceChildren();
      if (kind === 'image') {
        const img = document.createElement('img');
        img.alt = path.split('/').at(-1) ?? path;
        this.setImage(img, bytes, imageTypes[extension(path)]);
        this.element.append(img);
      } else if (kind === 'markdown' && !source) {
        this.showMarkdown(readText(bytes), snapshot, path, generation);
        if (anchor) this.scrollTo(anchor);
      } else {
        const pre = document.createElement('pre');
        pre.className = 'reader-code';
        const code = document.createElement('code');
        const text = readText(bytes);
        const lang = extension(path);
        const rendered = highlightText(text, languageFor[lang] ?? lang);
        if (rendered) code.innerHTML = rendered;
        else code.textContent = text;
        pre.append(code);
        this.element.append(pre);
      }
    } catch (error) {
      if (generation !== this.generation) return;
      const message = document.createElement('p');
      message.className = 'reader-placeholder';
      message.textContent = error instanceof Error ? error.message : String(error);
      const link = document.createElement('a');
      const version = comparison && !comparison.change.after ? comparison.baseline : snapshot;
      link.href = githubUrl(version, path, (comparison?.change.after ?? comparison?.change.before)?.type === 'tree');
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = '在 GitHub 查看固定版本';
      this.element.replaceChildren(message, link);
    }
  }

  private setImage(img: HTMLImageElement, bytes: Uint8Array, type: string) {
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
    this.urls.push(url);
    img.src = url;
  }

  scrollTo(anchor: string) {
    try { this.headings.get(decodeURIComponent(anchor))?.scrollIntoView(); } catch {}
  }

  private showMarkdown(text: string, snapshot: Snapshot, path: string, generation: number) {
    const prose = document.createElement('div');
    prose.className = 'prose reader-prose';
    prose.innerHTML = markdown.render(text);
    for (const heading of prose.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')) {
      const slug = (heading.textContent ?? '').trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replace(/ /g, '-');
      let key = slug;
      for (let suffix = 1; this.headings.has(key); suffix++) key = slug + '-' + suffix;
      this.headings.set(key, heading);
    }
    for (const link of prose.querySelectorAll('a')) {
      const href = link.getAttribute('href') ?? '';
      if (href.startsWith('#')) {
        link.onclick = event => {
          event.preventDefault();
          this.scrollTo(href.slice(1));
        };
        continue;
      }
      if (/^(https?:|mailto:)/i.test(href)) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        continue;
      }
      const target = href && resolvePath(path, href);
      if (target === undefined || !href) {
        link.removeAttribute('href');
        continue;
      }
      const entry = snapshot.entries.find(item => item.path === target);
      const fragment = href.includes('#') ? href.slice(href.indexOf('#') + 1) : undefined;
      link.href = githubUrl(snapshot, target, entry?.type === 'tree') + (fragment ? '#' + fragment : '');
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      if (entry || target === '') link.onclick = event => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey &&
            this.follow(target, fragment)) event.preventDefault();
      };
    }
    this.element.append(prose);
    const observer = new IntersectionObserver(items => {
      for (const { target, isIntersecting } of items) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (generation !== this.generation || !(target instanceof HTMLImageElement)) continue;
        const resource = resolvePath(path, target.dataset.resource ?? '');
        const mime = resource && imageTypes[extension(resource)];
        if (!resource || !mime) continue;
        snapshot.readFile(resource).then(bytes => {
          if (generation === this.generation) this.setImage(target, bytes, mime);
        }).catch(() => {});
      }
    }, { root: this.element, rootMargin: '150px' });
    for (const img of prose.querySelectorAll('img[data-resource]')) observer.observe(img);
    this.imageObserver = observer;
  }

  private imageObserver?: IntersectionObserver;
}
