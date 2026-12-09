// 文件视图只负责呈现：文件内容及差异由 reading 提供，Markdown 和语法高亮分别复用本模块的渲染器。
// 仓库相对路径解析沿用 Core，不自行实现路径规则。
import { resolvePath, type Snapshot } from '@annouimo-web/reader';
import { readContent, githubUrl, extension, imageTypes, compareLines, type Comparison } from './reading';
import { markdown, imageLoadMargin } from './markdown';
import { highlightBlock } from './highlight';

// 一个视图维护当前阅读任务、图片临时 URL、标题锚点及图片观察器；
// 路径跳转交给外部阅读会话，不自行修改仓库或版本。
export class FileView {
  private generation = 0;
  private urls: string[] = [];
  private headings = new Map<string, HTMLElement>();

  constructor(private readonly element: HTMLElement, private readonly follow: (path: string, anchor?: string) => boolean) {}

  // 切换或关闭文件时，使旧异步任务失效、停止图片观察、清空正文与锚点，并释放临时 URL。
  clear() {
    this.generation++;
    this.imageObserver?.disconnect();
    this.element.replaceChildren();
    this.headings.clear();
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls = [];
  }

  // 每次打开文件从顶部显示加载状态，只允许当前任务安装读取结果；旧请求不主动取消。
  async show(snapshot: Snapshot, path: string, source: boolean, comparison?: Comparison, anchor?: string) {
    this.clear();
    this.element.scrollTop = 0;
    const generation = this.generation;
    this.element.textContent = '正在读取…';
    try {
      const content = await readContent(snapshot, path, source, comparison);
      if (generation !== this.generation) return;

      // 待实现设计：比较视图复用普通源码的 Shiki 高亮，分别对比较前后的完整源码
      // 进行语法识别，再按行差异组合展示，保留多行注释及混合语言的上下文。
      // 高亮失败时保留可读的纯文本差异；不改变原有比较规则。
      // 差异以带增删标记的纯文本行显示，不提供编辑器或双栏对比。
      // 正文无变化时提示对象模式或类型变化。
      if (content.kind === 'diff') {
        const { before, after } = content;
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

      // 待实现设计：源码阅读默认以注释为正文，按原有顺序与缩进关系呈现，
      // 去掉注释定界符，不自动生成标题、编号或解释。点击注释就地展开或收起
      // 其对应的真实代码，未被注释覆盖的代码保留独立、简洁的展开入口。
      // 初版按相邻注释与代码段顺序关联，不引入专用注释协议或强制嵌套结构。
      // 初步支持 TS、JS、Astro、CSS；无法可靠识别时保留原始源码，
      // 不将字符串内的注释符号误识别为注释，不丢弃任何源码。
      // 比较模式沿用相同的分离阅读：显示注释增删；注释未变而对应代码有变更时，
      // 在注释旁保留轻量变更标记，展开后查看实际差异。
      // 普通阅读按类型呈现：图片用临时 URL；Markdown 渲染后可定位标题；
      // 源码按扩展名尝试高亮，不支持时显示纯文本。
      // 先显示原文，再异步着色；高亮失败时保留原文。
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
        const pre = document.createElement('pre');
        pre.className = 'reader-code';
        const code = document.createElement('code');
        code.textContent = content.text;
        pre.append(code);
        this.element.append(pre);
        void highlightBlock(pre, extension(path));
      }
    // 读取或渲染失败时提供错误信息及固定版本 GitHub 链接；
    // 已删除文件的比较链接指向基准版本。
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

  // 图片通过 Blob URL 在 img 中呈现，SVG 也不内联到页面；记录 URL 以便清理。
  private setImage(img: HTMLImageElement, bytes: Uint8Array, type: string) {
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
    this.urls.push(url);
    img.src = url;
  }

  // 解析标题锚点并滚动；无效锚点不打断阅读。
  scrollTo(anchor: string) {
    try { this.headings.get(decodeURIComponent(anchor))?.scrollIntoView(); } catch {}
  }

  // 正文沿用 shared 的 prose 样式；生成标题索引、处理链接并按需加载图片。
  private showMarkdown(text: string, snapshot: Snapshot, path: string, generation: number) {
    const prose = document.createElement('div');
    prose.className = 'prose reader-prose';
    prose.innerHTML = markdown.render(text);
    // 标题锚点按小写文本生成，移除特殊符号，空格改为连字符；重复标题增加数字后缀。
    for (const heading of prose.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')) {
      const slug = (heading.textContent ?? '').trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replace(/ /g, '-');
      let key = slug;
      for (let suffix = 1; this.headings.has(key); suffix++) key = slug + '-' + suffix;
      this.headings.set(key, heading);
    }
    this.bindSnapshotLinks(prose, snapshot, path);
    this.element.append(prose);
    this.observeSnapshotImages(prose, snapshot, path, generation);

    // Markdown 先完成安全渲染，再按围栏指定的语言增强代码块；
    // 无语言标记的代码块不猜测语法。
    for (const pre of prose.querySelectorAll<HTMLPreElement>('pre')) {
      const code = pre.querySelector('code');
      const language = [...(code?.classList ?? [])].find(name => name.startsWith('language-'));
      if (language) void highlightBlock(pre, language.slice('language-'.length));
    }
  }

  // 页内链接定位标题，HTTP(S) 和 mailto 外链在新窗口打开。
  // 相对链接解析到同一快照：存在的目标优先在 Reader 打开；
  // 修饰键点击或无法内部跳转时保留 GitHub 固定版本链接，非法路径禁用。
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

  // 用 IntersectionObserver 在图片接近阅读区域时读取一次。
  // 仅解析同一快照中的受支持图片；失败保留占位，不自动重试。
  // 过期任务不得替换当前图片；资源释放由 clear 负责。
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
