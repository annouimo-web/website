import { Reader } from '@annouimo-web/reader';
import { mountReader } from './agents/reader';
import { mountGitDemo } from './git/agents/demo';

// 真实阅读器复用独立的 Reader Core；设计预览使用本地模拟数据。
for (const root of document.querySelectorAll<HTMLElement>('[data-reader]')) {
  if (root.hasAttribute('data-git-demo')) {
    mountGitDemo(root);
  } else {
    mountReader(root, new Reader());
  }
}
