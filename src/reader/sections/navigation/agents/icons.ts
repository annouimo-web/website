import type { Node } from '../model';

// Small monochrome symbols share the existing 16px navigation grid.
// Only fixed, local SVG markup is used; repository names never enter the markup.
const svg = (body: string) => '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';
const page = '<path d="M3.5 1.5h5.8l3.2 3.2v9.8h-9zM9.3 1.5v3.2h3.2"/>';
const folder = '<path d="M1.5 4h5l2 2h6v7H1.5z"/>';
const letter = (value: string) => svg('<text x="8" y="11.3" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.5" font-weight="600" fill="currentColor" stroke="none">' + value + '</text>');

const icons = {
  org: svg('<path d="M3 14V2h10v12M1 14h14M6 5h1m2 0h1M6 8h1m2 0h1M7 14v-3h2v3"/>'),
  repo: svg('<path d="M3 2h10v12H4a2 2 0 0 1-2-2V4a2 2 0 0 1 1-2ZM3 11h10M5 5h5"/>'),
  dir: svg(folder),
  // Folder + sparkle: AI-delegated work, including a compressed path ending in agents.
  agents: svg('<path d="M1.5 4h5l2 2h6v7H1.5zM8 7l.8 1.7L10.5 9.5l-1.7.8L8 12l-.8-1.7-1.7-.8 1.7-.8z"/>'),
  file: svg(page),
  document: svg(page + '<path d="M5.5 7.5h5M5.5 10h5M5.5 12h3"/>'),
  markdown: svg('<path d="M2 4h12v8H2zM4 9V6.5l2 2 2-2V9m2-1.5 2 2 2-2M12 6v3"/>'),
  code: svg('<path d="m5 4-4 4 4 4m6-8 4 4-4 4M9.5 2 6.5 14"/>'),
  python: letter('Py'),
  javascript: letter('JS'),
  typescript: letter('TS'),
  rust: letter('Rs'),
  c: letter('C'),
  cpp: letter('C+'),
  go: letter('Go'),
  shell: svg('<rect x="1.5" y="3" width="13" height="10" rx="1"/><path d="m4 6 2 2-2 2m4 0h3"/>'),
  data: svg('<path d="M5.5 2.5H4c-1 0-1 1-1 2v2L1.5 8 3 9.5v2c0 1 0 2 1 2h1.5m5-11H12c1 0 1 1 1 2v2L14.5 8 13 9.5v2c0 1 0 2-1 2h-1.5M7 6h2M7 10h2"/>'),
  table: svg('<rect x="2" y="2.5" width="12" height="11" rx="1"/><path d="M2 6h12M2 10h12M6 2.5v11M10 6v7.5"/>'),
  web: svg('<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><path d="M1.5 5.5h13M4 4h.1m2 0h.1m.4 3.5L4 9.5l2.5 2m3-4 2.5 2-2.5 2"/>'),
  image: svg('<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><circle cx="5" cy="6" r="1.3"/><path d="m2 12 4-3.5 2.5 2 2.5-3 3 3"/>'),
  pdf: letter('PDF'),
  media: svg('<rect x="2" y="3" width="12" height="10" rx="1"/><path d="m6.5 5.5 4 2.5-4 2.5z"/>'),
  model: svg('<path d="m8 1.5 6 3.3v6.4L8 14.5l-6-3.3V4.8zM2 4.8 8 8l6-3.2M8 8v6.5"/>'),
  config: svg('<path d="M2 4h12M2 8h12M2 12h12"/><circle cx="5" cy="4" r="1.5" fill="var(--ann-paper)"/><circle cx="11" cy="8" r="1.5" fill="var(--ann-paper)"/><circle cx="6" cy="12" r="1.5" fill="var(--ann-paper)"/>'),
  git: svg('<path d="m8 1.5 6.5 6.5L8 14.5 1.5 8zM5.5 5.5l5 5M8 8l2-2"/><circle cx="5.5" cy="5.5" r=".8"/><circle cx="10.5" cy="10.5" r=".8"/>'),
  lock: svg('<rect x="3.5" y="7" width="9" height="7" rx="1"/><path d="M5.5 7V4a2.5 2.5 0 0 1 5 0v3M8 10v1.5"/>'),
};

type IconKind = keyof typeof icons;
const extensions: Record<string, IconKind> = {
  md:'markdown', markdown:'markdown', mdx:'markdown', txt:'document', rst:'document', adoc:'document', tex:'document',
  py:'python', pyw:'python', js:'javascript', mjs:'javascript', cjs:'javascript', jsx:'javascript',
  ts:'typescript', tsx:'typescript', mts:'typescript', cts:'typescript', rs:'rust', c:'c', h:'c',
  cpp:'cpp', cc:'cpp', cxx:'cpp', hpp:'cpp', hxx:'cpp', go:'go',
  sh:'shell', bash:'shell', zsh:'shell', fish:'shell', ps1:'shell', bat:'shell', cmd:'shell',
  java:'code', kt:'code', swift:'code', rb:'code', lua:'code', cs:'code', php:'code', r:'code', m:'code', jl:'code', sql:'code',
  html:'web', htm:'web', astro:'web', vue:'web', svelte:'web', css:'web', scss:'web', less:'web',
  json:'data', jsonc:'data', toml:'data', yaml:'data', yml:'data', xml:'data', ini:'config', conf:'config', cfg:'config',
  csv:'table', tsv:'table', xls:'table', xlsx:'table',
  svg:'image', png:'image', jpg:'image', jpeg:'image', gif:'image', webp:'image', avif:'image', ico:'image', bmp:'image',
  pdf:'pdf', mp3:'media', wav:'media', ogg:'media', mp4:'media', webm:'media', mov:'media',
  step:'model', stp:'model', stl:'model', obj:'model', gltf:'model', glb:'model',
  lock:'lock',
};

export function iconKind(node: Node): IconKind {
  if (node.kind === 'dir') return node.muted || node.name.split('/').at(-1) === 'agents' ? 'agents' : 'dir';
  if (node.kind !== 'file') return node.kind;
  const name = (node.path ?? node.name).split('/').at(-1)!.toLowerCase();
  if (['.gitignore','.gitattributes','.gitmodules'].includes(name)) return 'git';
  if (/^(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|.*\.lock)$/.test(name)) return 'lock';
  if (/^(readme|license|copying|changelog|notice)(\.|$)/.test(name) && !name.includes('.')) return 'document';
  if (['dockerfile','makefile','justfile','.editorconfig','.npmrc','.env'].includes(name)) return 'config';
  const ext = name.includes('.') ? name.split('.').at(-1)! : '';
  return Object.hasOwn(extensions, ext) ? extensions[ext] : 'file';
}

export function nodeIcon(node: Node) {
  return icons[iconKind(node)];
}
