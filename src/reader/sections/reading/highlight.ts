import highlight from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import python from 'highlight.js/lib/languages/python';
import json from 'highlight.js/lib/languages/json';
import bash from 'highlight.js/lib/languages/bash';
import markdownLanguage from 'highlight.js/lib/languages/markdown';

// 浏览器端仅注册以下八种语言；不加载完整语言包，也不自动猜测语言。
// 公开站使用 Shiki，这里仍是独立的运行时高亮方案。
const languages = { javascript, typescript, xml, css, python, json, bash, markdown: markdownLanguage };
for (const [name, language] of Object.entries(languages)) highlight.registerLanguage(name, language);

export const languageFor: Record<string, string> = { js:'javascript',mjs:'javascript',cjs:'javascript',ts:'typescript',tsx:'typescript',jsx:'javascript',astro:'xml',html:'xml',py:'python',sh:'bash',md:'markdown' };
// 达到 100,000 个 UTF-16 码元时不再计算语法高亮，直接显示原文。
export const highlightText = (text: string, language: string) =>
  text.length < 100_000 && highlight.getLanguage(language)
    ? highlight.highlight(text, { language, ignoreIllegals: true }).value
    : '';
