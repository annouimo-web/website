// 运行时高亮使用 Highlight.js，公开站使用 Shiki；两者目前没有共用高亮实现。
// 只加载八种语言模块，而非完整语言包。
import highlight from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import python from 'highlight.js/lib/languages/python';
import json from 'highlight.js/lib/languages/json';
import bash from 'highlight.js/lib/languages/bash';
import markdownLanguage from 'highlight.js/lib/languages/markdown';

// 注册已引入的语言，不自动猜测语言。
const languages = { javascript, typescript, xml, css, python, json, bash, markdown: markdownLanguage };
for (const [name, language] of Object.entries(languages)) highlight.registerLanguage(name, language);

// 文件扩展名映射：Astro 与 HTML 采用 XML 高亮，JS/TS 及常见扩展名归入对应语言。
export const languageFor: Record<string, string> = { js:'javascript',mjs:'javascript',cjs:'javascript',ts:'typescript',tsx:'typescript',jsx:'javascript',astro:'xml',html:'xml',py:'python',sh:'bash',md:'markdown' };
// 未注册语言或达到 100,000 个 UTF-16 码元时返回空结果，由调用方显示原文。
export const highlightText = (text: string, language: string) =>
  text.length < 100_000 && highlight.getLanguage(language)
    ? highlight.highlight(text, { language, ignoreIllegals: true }).value
    : '';
