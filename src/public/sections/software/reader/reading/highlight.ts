// Reader 在浏览器中使用 Shiki，和公开站共用主题与配色，但不共用高亮流程。
// 使用 JavaScript 正则引擎，不下载 WebAssembly；Astro 使用 Shiki 自带的语法规则。
// 第一次需要高亮时才初始化引擎和主题，之后重复使用；每种语言也在需要时才加载。
import { codeThemes } from '../../../../../shared/highlight/themes.mjs';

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

const aliases: Record<string, Language> = {
  js: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'typescript', mts: 'typescript', cts: 'typescript',
  py: 'python', bash: 'shellscript', sh: 'shellscript', shell: 'shellscript', md: 'markdown', htm: 'html',
};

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

// 高亮完整文件，而不是单独处理差异行或折叠的代码段，这样能保留多行语法的上下文。
// 同时生成明暗两套颜色，切换主题时不用重新解析；合并颜色和样式相同的相邻 token，以减少 DOM 节点。
// 文件达到 100,000 个 UTF-16 码元时不高亮，单行高亮长度限制为 2,000。
// 不猜测未知语言，逐行核对高亮结果与原文；失败就保留原文。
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
    if (lines.length === expected.length - 1 && expected.at(-1) === '') lines.push(document.createElement('span'));
    if (!pre || !code || lines.length !== expected.length ||
        lines.some((line, i) => line.textContent !== expected[i])) return;

    // 注释阅读需要再解析一次，用 Shiki 返回的 TextMate 语法分类判断哪些行是注释。
    // 只有整行非空白内容都属于注释才提取，行尾注释仍留在代码里。
    // 存在超长行时跳过注释识别；没有可靠分类的行也不提取。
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
      } catch { /* 仍可显示高亮后的源码。 */ }
    }
    return { pre, code, lines, commentLines };
  } catch {
  }
}

// Markdown 中的代码块先显示纯文本，再换成高亮后的内容。
// 如果原文已经变化，或代码块已被移出页面，就放弃这次高亮结果。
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
