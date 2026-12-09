import { resolvePath, type Snapshot } from '@annouimo-web/reader';
import { readContent, githubUrl, extension, imageTypes, markdown, compareLines, imageLoadMargin, type Comparison } from '../reading';
import { highlightText, languageFor } from '../highlight';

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

  async show(snapshot: Snapshot, path: string, source: boolean, comparison?: Comparison, anchor?: string) {
    this.clear();
    this.element.scrollTop = 0;
    const generation = this.generation;
    this.element.textContent = '正在读取…';
    try {
      const content=await readContent(snapshot,path,source,comparison);
      if(generation!==this.generation)return;
      if(content.kind==='diff'){
        const {before,after}=content;
        const parts = compareLines(before, after);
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

      this.element.replaceChildren();
      if(content.kind==='image'){
        const img=document.createElement('img');
        img.alt=path.split('/').at(-1)??path;
        this.setImage(img,content.bytes,content.mime);
        this.element.append(img);
      }else if(content.kind==='markdown'){
        this.showMarkdown(content.text,snapshot,path,generation);
        if(anchor)this.scrollTo(anchor);
      }else{
        const pre = document.createElement('pre');
        pre.className = 'reader-code';
        const code = document.createElement('code');
        const text = content.text;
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
    this.bindSnapshotLinks(prose, snapshot, path);
    this.element.append(prose);
    this.observeSnapshotImages(prose, snapshot, path, generation);
  }

  // 本地链接优先进入同一固定版本，外部链接在新窗口打开。
  private bindSnapshotLinks(prose: HTMLElement, snapshot: Snapshot, path: string) {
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
  }

  // 只读取同一快照里的受支持图片；过期阅读操作不得替换当前图片。
  private observeSnapshotImages(prose: HTMLElement, snapshot: Snapshot, path: string, generation: number) {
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
    }, { root: this.element, rootMargin: imageLoadMargin });
    for (const img of prose.querySelectorAll('img[data-resource]')) observer.observe(img);
    this.imageObserver = observer;
  }

  private imageObserver?: IntersectionObserver;
}
