// 文件内容由 reading 读取，源码和差异交给 code 显示，Markdown 使用独立的渲染器。
// 切换或关闭文件时，丢弃上一次的显示任务并释放图片临时 URL；已经发出的读取请求不取消。
import { resolvePath, type Snapshot } from '@annouimo-web/reader';
import { readContent, githubUrl, extension, imageTypes, type Comparison } from './content';
import { markdown, imageLoadMargin } from './markdown';
import { highlightBlock } from './highlight';
import { mountCode } from './code';
import { githubReaderLink } from '../workspace/links';
import { errorMessage } from '../workspace/preferences';


function sourceLanguage(path:string){
  const name=path.split('/').at(-1)?.toLowerCase();
  if(name==='cmakelists.txt')return 'cmake';
  if(name==='makefile'||name==='gnumakefile')return 'make';
  if(name==='dockerfile'||name?.startsWith('dockerfile.'))return 'docker';
  return extension(path);
}
export class FileView {
  private generation = 0;
  private urls: string[] = [];
  private headings = new Map<string, HTMLElement>();

  constructor(private readonly element: HTMLElement, private readonly follow: (path: string, anchor?: string) => boolean, private readonly onAccessError=()=>false) {}

  // 打开文件时从顶部显示加载状态，根据内容类型选择阅读方式。
  // 两个版本正文相同时，提示文件模式或类型变化。
  // 读取或显示失败时给出原因和固定版本的 GitHub 链接；已删除文件指向基准版本。
  async show(snapshot: Snapshot, path: string, source: boolean, comparison?: Comparison, anchor?: string) {
    this.clear();
    this.element.scrollTop = 0;
    const generation = this.generation;
    this.element.textContent = '正在读取…';
    try {
      const content = await readContent(snapshot, path, source, comparison);
      if (generation !== this.generation) return;

      if (content.kind === 'diff') {
        const { before, after } = content;
        if (before === after) {
          const pre = document.createElement('pre');
          pre.className = 'reader-diff';
          pre.textContent = '正文相同。对象模式或类型有变化。';
          this.element.replaceChildren(pre);
        } else {
          mountCode(this.element, after, sourceLanguage(path), before);
        }
        return;
      }

      this.element.replaceChildren();
      if (content.kind === 'image') {
        const img = document.createElement('img');
        img.alt = path.split('/').at(-1) ?? path;
        this.setImage(img, content.bytes, content.mime);
        this.element.append(img);
      } else if (content.kind === 'markdown') {
        this.showMarkdown(content.text, snapshot, path, generation);
        if (anchor) this.scrollTo(anchor);
      } else {
        mountCode(this.element, content.text, sourceLanguage(path));
      }
    } catch (error) {
      if (generation !== this.generation||this.onAccessError()) return;
      const message = document.createElement('p');
      message.className = 'reader-placeholder';
      message.textContent = errorMessage(error);
      const link = document.createElement('a');
      const version = comparison && !comparison.change.after ? comparison.baseline : snapshot;
      link.href = githubUrl(version, path, (comparison?.change.after ?? comparison?.change.before)?.type === 'tree');
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = '在 GitHub 查看固定版本';
      this.element.replaceChildren(message, link);
    }
  }

  clear() {
    this.generation++;
    this.imageObserver?.disconnect();
    this.element.replaceChildren();
    this.headings.clear();
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls = [];
  }

  scrollTo(anchor: string) {
    try { this.headings.get(decodeURIComponent(anchor))?.scrollIntoView(); } catch {}
  }

  // Markdown 沿用公开站的正文样式。根据标题文字生成页内锚点，重复标题加数字后缀。
  // 只高亮标明语言的代码块。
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

    for (const pre of prose.querySelectorAll<HTMLPreElement>('pre')) {
      const code = pre.querySelector('code');
      const language = [...(code?.classList ?? [])].find(name => name.startsWith('language-'));
      if (language) void highlightBlock(pre, language.slice('language-'.length));
    }
  }

  // 页内链接跳转到标题；外部 HTTP(S) 和 mailto 链接在新窗口打开。
  // 相对链接优先在同一版本的 Reader 中打开，修饰键点击或无法内部跳转时转到 GitHub。
  // 无法解析的路径不允许跳转。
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
        const reader=githubReaderLink(href);
        if(reader)link.href=reader;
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

  // 图片使用 Blob URL 显示，SVG 也不直接插入页面。
  // Markdown 中的图片接近阅读区域时才从同一版本读取；失败保留占位，不自动重试。
  private setImage(img: HTMLImageElement, bytes: Uint8Array, type: string) {
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
    this.urls.push(url);
    img.src = url;
  }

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
        }).catch(() => {if(generation===this.generation)this.onAccessError();});
      }
    }, { root: this.element, rootMargin: imageLoadMargin });
    for (const img of prose.querySelectorAll('img[data-resource]')) observer.observe(img);
    this.imageObserver = observer;
  }

  private imageObserver?: IntersectionObserver;
}
