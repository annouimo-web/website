import MarkdownIt from 'markdown-it';

export function createRuntimeMarkdown() {
  return new MarkdownIt({html:false});
}

// 数学插件仅在实际包含美元符号的正文中按需加载，普通清单不加载公式引擎。
export async function enableRuntimeMath(markdown:MarkdownIt) {
  const {katex}=await import('@mdit/plugin-katex');
  return markdown.use(katex,{trust:false,throwOnError:false,strict:'ignore',maxExpand:500,maxSize:20});
}
