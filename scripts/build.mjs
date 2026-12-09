import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

// 公开内容只由 public 构建导入；管理端与预览入口不读取 writing。
const target = process.argv[2] || 'public';
if (!['public', 'admin', 'reader', 'preview'].includes(target)) throw new Error('Unknown build target: ' + target);

const revision = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
const branch = process.env.GITHUB_REF_NAME
  || execSync('git branch --show-current', { encoding: 'utf8' }).trim()
  || 'detached HEAD';

function build(app, preview = false) {
  const env = {
    ...process.env,
    WEBSITE_TARGET: app,
    WEBSITE_PAGES_PREVIEW: preview ? '1' : '0',
    WEBSITE_PREVIEW_BRANCH: branch,
    WEBSITE_PREVIEW_REVISION: revision,
  };
  if (app === 'public') execSync('npm run content:sync', { env, stdio: 'inherit' });
  if (app === 'reader') execSync('node src/reader/sections/agents/prepare.mjs', { env, stdio: 'inherit' });
  execSync('npm exec -- astro build', { env, stdio: 'inherit' });
}

if (target === 'preview') {
  // 先构建总入口，再分别生成各个真实应用，避免根目录构建清理子产物。
  build('preview', true);
  build('public', true);
  build('admin', true);
  build('reader', true);
  const root = 'dist/preview';
  const info = JSON.parse(readFileSync(root + '/public/build-info.json', 'utf8'));
  writeFileSync(root + '/build-info.json', JSON.stringify({ ...info, branch }, null, 2) + '\n');
  writeFileSync(root + '/revision.txt', revision + '\n');
} else {
  build(target);
}
