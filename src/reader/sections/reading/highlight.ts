// 迁移至 Shiki，移除 Highlight.js。
// Reader 在浏览器运行时完成高亮，使用 shared 的主题配置与配色样式；
// 运行时高亮器仍归 Reader 所有，不预建公共运行时高亮服务。
// 使用 Shiki 原生 Astro 语言定义，覆盖前置脚本及模板中的混合语法。
// 控制浏览器端加载及计算成本，仅加载实际需要的语言；
// 高亮失败或不支持的语言仍可按纯文本阅读。
// 具体使用 Shiki Core 与 JavaScript 正则引擎，不下载 WebAssembly。
import { codeThemes } from '../../../shared/highlight/themes.mjs';

// 仅打包这些入口及其语法依赖；首次遇到相应语言才加载，不自动猜测语言。
const languages = {
  astro: () => import('@shikijs/langs/astro'),
  javascript: () => import('@shikijs/langs/javascript'),
  typescript: () => import('@shikijs/langs/typescript'),
  jsx: () => import('@shikijs/langs/jsx'),
  tsx: () => import('@shikijs/langs/tsx'),
  html: () => import('@shikijs/langs/html'),
  xml: () => import('@shikijs/langs/xml'),
  css: () => import('@shikijs/langs/css'),
  python: () => import('@shikijs/langs/python'),
  json: () => import('@shikijs/langs/json'),
  shellscript: () => import('@shikijs/langs/shellscript'),
  markdown: () => import('@shikijs/langs/markdown'),
};
type Language = keyof typeof languages;

// 文件扩展名和 Markdown 围栏别名使用同一份映射；未支持的语言保持原文。
const aliases: Record<string, Language> = {
  js: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'typescript', mts: 'typescript', cts: 'typescript',
  py: 'python', bash: 'shellscript', sh: 'shellscript', shell: 'shellscript', md: 'markdown', htm: 'html',
};

// 第一次需要高亮时才初始化引擎和两套主题；整个页面复用同一实例。
async function createHighlighter() {
  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([
    import('shiki/core'),
    import('shiki/engine/javascript'),
  ]);
  return createHighlighterCore({
    engine: createJavaScriptRegexEngine(),
    themes: [import('@shikijs/themes/github-light'), import('@shikijs/themes/github-dark')],
    langs: [],
  });
}
let highlighter: ReturnType<typeof createHighlighter> | undefined;

// 将完整源码的高亮结果用于比较视图和注释阅读中展开的源码。
// 先识别完整文件的语法，再按原有行或代码段取出高亮结果；
// 不对零散差异行独立解析，不引入第二套高亮机制。
// 维持原有 100,000 UTF-16 码元上限，并限制单行高亮长度为 2,000；
// 不支持的语言、加载失败或着色异常均保留原文。
export async function highlightSource(text: string, language: string, comments = false) {
  const name = language.toLowerCase();
  const lang = Object.hasOwn(aliases, name) ? aliases[name] : name;
  if (!text || text.length >= 100_000 || !Object.hasOwn(languages, lang)) return;
  try {
    const engine = await (highlighter ??= createHighlighter());
    if (!engine.getLoadedLanguages().includes(lang)) {
      const grammar = await languages[lang as Language]();
      if (!engine.getLoadedLanguages().includes(lang)) await engine.loadLanguage(grammar.default);
    }

    // 生成两套颜色，不在主题变化时重新解析；合并同样式 token，减少 DOM 节点。
    const normalized = text.replace(/\r\n?/g, '\n');
    const html = engine.codeToHtml(normalized, {
      lang,
      themes: codeThemes,
      defaultColor: false,
      tokenizeMaxLineLength: 2_000,
      mergeSameStyleTokens: true,
    });

    const template = document.createElement('template');
    template.innerHTML = html;
    const pre = template.content.querySelector('pre');
    const code = pre?.querySelector('code');
    const lines = Array.from(code?.querySelectorAll<HTMLElement>(':scope > .line') ?? []);
    const expected = normalized.split('\n');
    // 验证逐行文本一致；末尾空行可能由高亮器省略。
    if (lines.length === expected.length - 1 && expected.at(-1) === '') lines.push(document.createElement('span'));
    if (!pre || !code || lines.length !== expected.length ||
        lines.some((line, i) => line.textContent !== expected[i])) return;

    // 注释识别复用 TextMate 作用域，仅完整注释行参与分离。
    // 超长行、缺少作用域或识别失败时不猜测；行尾注释始终随源码保留。
    const commentLines = new Set<number>();
    if (comments && !expected.some(line => line.length > 2_000)) {
      try {
        const tokens = engine.codeToTokensBase(normalized, {
          lang, theme: codeThemes.light, includeExplanation: 'scopeName', tokenizeMaxLineLength: 2_000,
        });
        tokens.forEach((line, i) => {
          const pieces = line.flatMap(token => token.explanation ?? []);
          if (pieces.map(piece => piece.content).join('') !== expected[i] || !expected[i]?.trim()) return;
          if (pieces.every(piece => !piece.content.trim() ||
              piece.scopes.some(scope => scope.scopeName.startsWith('comment.')))) commentLines.add(i);
        });
      } catch { /* 注释识别失败不影响普通高亮。 */ }
    }
    return { pre, code, lines, commentLines };
  } catch {
    // 高亮是可选增强，不阻止文件阅读。
  }
}

// 源码和 Markdown 代码块先显示纯文本，再异步着色。
// 只安装 Shiki 生成的着色节点，保留原有容器及滚动布局。
// 已切换文件或文本发生变化时放弃结果；不允许高亮改变源码文字。
export async function highlightBlock(pre: HTMLPreElement, language: string) {
  const code = pre.querySelector('code');
  const text = code?.textContent ?? '';
  if (!code || !pre.isConnected) return;
  const result = await highlightSource(text, language);
  if (!result || !pre.isConnected || code.textContent !== text ||
      result.code.textContent !== text.replace(/\r\n?/g, '\n')) return;
  pre.classList.add('shiki');
  pre.style.cssText = result.pre.style.cssText;
  code.replaceChildren(...result.code.childNodes);
}
