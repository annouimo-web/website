import { Reader, GitHubError, compare, searchPaths, type Branch, type Repository, type Snapshot, type FileChange } from '@annouimo-web/reader';
import { FileView, fileKind, githubUrl } from './content';
import { errorMessage, loadPreferences, savePreferences, type Position } from './preferences';
import { makeTree, findPath, type Node } from './model';
import { mountNavigation } from './navigation';
import type {AnnSelect} from '../../../shared/design/controls/agents/select';
export function mountReader(root:HTMLElement){
 const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
 const stage = $('[data-stage]'), reading = $('[data-reading]'), file = $('[data-file]');
 const version=$<AnnSelect>('#reader-version'),repository=$<AnnSelect>('#reader-repository'),organization=$<AnnSelect>('#reader-org');
 const core = new Reader();
 const settings = loadPreferences();
 const fileView = new FileView(file, followPath);
 let owner = settings.lastReading?.repo.split('/')[0] ?? settings.owners[0] ?? '';
 let repo = '', tracked = '', tip = '';
 let repos: Repository[] = [], branches: Branch[] = [];
 let snapshot: Snapshot | undefined, baseline: Snapshot | undefined;
 let changes: FileChange[] = [], difference: FileChange | undefined;
 let roots: Node[] = [], path: Node[] = [], full = false, source = false, wrap = true;
 let anchor: string | undefined;
 let displayed = '', lastWidth = 0, operation = 0, busy = false;
 const remembered = new Map<string, Position>();
 if (settings.lastReading) remembered.set(settings.lastReading.repo, settings.lastReading);
 const navigation = mountNavigation(root, select);
 const drawNav = (animate: boolean) => navigation({
  path, reading: current()?.kind === 'file' || !!difference, full, version: snapshot?.commit, animate,
 });
 const current = () => path.at(-1);
 const button = (label: string, action: () => void) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.onclick = action;
  return button;
 };

 function persist() {
  if (snapshot) {
   const position = { repo, branch: tracked, commit: snapshot.commit, path: current()?.path ?? '' };
   settings.lastReading = position;
   remembered.delete(repo);
   remembered.set(repo, position);
  }
  savePreferences(settings);
 }

 function select(node: Node, fragment?: string) {
  anchor = fragment;
  path = findPath(roots, node.id);
  difference = undefined;
  full = false;
  source = false;
  notice('');
  persist();
  render(true);
 }

 function followPath(target: string, fragment?: string) {
  const node = findPath(roots, target ? repo + '/' + target : repo).at(-1);
  if (!node) return false;
  select(node, fragment);
  return true;
 }

 function close() {
  if (difference) {
   difference = undefined;
   render(true);
  } else if (current()?.kind === 'file') {
   const parent = path.at(-2);
   if (parent) select(parent);
  }
 }
 function setChoices(key: string, control: AnnSelect, choices: {value: string; label: string}[], selected: string) {
  const single = $('[data-single-' + key + ']');
  $('[data-' + key + ']').hidden = choices.length <= 1;
  single.hidden = choices.length !== 1;
  single.textContent = choices[0]?.label ?? '';
  const signature = JSON.stringify(choices);
  if (typeof control.setOptions !== 'function') return;
  if (control.dataset.signature !== signature) {
   control.setOptions(choices, selected);
   control.dataset.signature = signature;
  } else if (control.value !== selected) control.value = selected;
 }

 function updateToolbar() {
  const crumb = $('[data-breadcrumb]');
  crumb.replaceChildren();
  for (const node of path.filter(node => node.kind !== 'org')) {
   if (crumb.childElementCount) {
    const separator = document.createElement('span');
    separator.textContent = '›';
    separator.setAttribute('aria-hidden', 'true');
    crumb.append(separator);
   }
   crumb.append(button(node.name, () => select(node)));
  }
  crumb.scrollLeft = crumb.scrollWidth;
  setChoices('org', organization, settings.owners.map(value => ({value,label:value})), owner);
  setChoices('repository', repository, visibleRepos().map(item => ({value: item.fullName, label: item.fullName.split('/')[1]})), repo);
  const branchChoices = branches.map(item => ({ value: item.name, label: item.name }));
  if (tracked && !branchChoices.some(item => item.value === tracked)) {
   branchChoices.unshift({ value: tracked, label: tracked + '（已移除）' });
  }
  setChoices('version', version, branchChoices, tracked);
  const link = $<HTMLAnchorElement>('[data-github]');
  link.hidden = !snapshot;
  if (snapshot) {
   const target = difference?.path ?? current()?.path;
   const deleted = difference && !difference.after;
   const tree = difference ? (difference.after ?? difference.before)?.type === 'tree' : current()?.kind !== 'file';
   link.href = githubUrl(deleted && baseline ? baseline : snapshot, target, tree);
  }
  $('[data-status]').textContent = snapshot
   ? repo + ' · ' + tracked + ' · ' + snapshot.commit.slice(0, 7)
   : (owner || '公开仓库');
  for (const selector of ['[data-reset]', '[data-search-open]', '[data-history-open]', '[data-check-update]']) {
   $<HTMLButtonElement>(selector).disabled = busy || !snapshot;
  }
  const accept = $<HTMLButtonElement>('[data-accept-update]');
  accept.hidden = !(snapshot && tip && tip !== snapshot.commit);
  accept.disabled = busy;
  accept.textContent = '切换到 ' + tip.slice(0, 7);
  const empty = $('[data-empty]');
  empty.hidden = !!snapshot;
  empty.textContent = busy ? '正在载入公开仓库…' : '从设置中关注所有者或刷新仓库列表。';
 }

 function drawFile() {
  const node = current();
  const target = difference?.path ?? node?.path;
  const open = !!snapshot && !!target && (node?.kind === 'file' || !!difference);
  reading.hidden = !open;
  reading.classList.toggle('is-full', full || stage.clientWidth < 700);
  if (!open || !snapshot || !target) {
   if (displayed) fileView.clear();
   displayed = '';
   return;
  }
  const kind = fileKind(target);
  const entry = snapshot.entries.find(item => item.path === target) ?? difference?.before;
  $('[data-filename]').textContent = target.split('/').at(-1) ?? target;
  $('[data-filemeta]').textContent = target + (entry?.size === undefined ? '' : ' · ' + entry.size.toLocaleString() + ' B');
  $('[data-source]').hidden = kind !== 'markdown' || !!difference;
  $('[data-source]').textContent = source ? '预览' : '源码';
  $('[data-diff]').hidden = !baseline || !changes.some(item => item.path === target) ||
   (!!difference && (!difference.after || node?.path !== target));
  $('[data-diff]').textContent = difference ? '正文' : '差异';
  $('[data-wrap]').hidden = !difference && kind !== 'text' && !source;
  $('[data-wrap]').textContent = wrap ? '不换行' : '换行';
  $('[data-full]').textContent = full ? '退出全屏' : '全屏';
  $('[data-full]').hidden = stage.clientWidth < 700;
  file.classList.toggle('is-wrapped', wrap);
  const key = JSON.stringify([repo, snapshot.commit, target, source, difference && baseline?.commit]);
  if (key === displayed) {
   if (anchor) fileView.scrollTo(anchor);
  } else {
   displayed = key;
   void fileView.show(snapshot, target, source, difference && baseline ? { baseline, change: difference } : undefined, anchor);
  }
  anchor = undefined;
 }

 function render(animate = false) {
  updateToolbar();
  drawFile();
  drawNav(animate);
 }

 function notice(message: string) { $('[data-notice]').textContent = message; }
 function visibleRepos() {
  return repos.filter(item => (settings.archived || !item.archived) && !settings.hidden.includes(item.fullName));
 }

 /** Only the latest navigation or refresh may replace the view. */
 async function run(work: (isCurrent: () => boolean) => Promise<void>) {
  const token = ++operation;
  const isCurrent = () => token === operation;
  busy = true;
  notice('正在读取…');
  render();
  try {
   await work(isCurrent);
   if (isCurrent() && $('[data-notice]').textContent === '正在读取…') notice('');
  } catch (error) {
   if (isCurrent()) {
    if (snapshot && !core.isAccessible(snapshot.repository)) {
     snapshot = baseline = undefined;
     difference = undefined;
     roots = [];
     path = [];
    }
    notice(errorMessage(error));
   }
  } finally {
   if (isCurrent()) {
    busy = false;
    render(true);
   }
  }
 }

 function install(next: Snapshot, branch: string, head: string, previousPath: string) {
  snapshot = next;
  tracked = branch;
  tip = head;
  roots = makeTree(repo, snapshot);
  let candidate = previousPath;
  for (;;) {
   path = findPath(roots, candidate ? repo + '/' + candidate : repo);
   if (path.length || !candidate) break;
   candidate = candidate.includes('/') ? candidate.slice(0, candidate.lastIndexOf('/')) : '';
  }
  changes = baseline ? compare(baseline, snapshot) : [];
  difference = undefined;
  full = source = false;
  persist();
 }

 async function browseRepository(target: string, isCurrent: () => boolean) {
  const available = await core.listBranches(target);
  if (!isCurrent()) return;
  const saved = remembered.get(target);
  const defaultBranch = repos.find(item => item.fullName === target)?.defaultBranch;
  const branch = available.find(item => item.name === saved?.branch)
   ?? available.find(item => item.name === (target === 'annouimo-web/website' ? 'dev' : defaultBranch))
   ?? available.find(item => item.name === defaultBranch) ?? available[0];
  if (!branch) {
   repo = target;
   branches = available;
   roots = []; path = [];
   snapshot = baseline = undefined;
   notice('此仓库没有可读分支。');
   return;
  }
  let next: Snapshot;
  try {
   next = await core.open(target, saved?.branch === branch.name ? saved.commit : branch.commit);
  } catch (error) {
   if (!(error instanceof GitHubError) || error.status !== 404 || !saved || saved.commit === branch.commit) throw error;
   next = await core.open(target, branch.commit);
  }
  if (!isCurrent()) return;
  repo = target;
  branches = available;
  baseline = undefined;
  install(next, branch.name, branch.commit, saved?.path ?? '');
 }

 async function browseOwner(target: string, isCurrent: () => boolean, refresh = false) {
  const items = await core.listRepositories(target, refresh);
  if (!isCurrent()) return;
  const previousRepo = owner === target ? repo : '';
  if (refresh && previousRepo && !items.some(item => item.fullName === previousRepo)) {
   try { await core.listBranches(previousRepo, true); }
   catch (error) { if (core.isAccessible(previousRepo)) throw error; }
   if (!isCurrent()) return;
  }
  owner = target;
  repos = items;
  const visible = visibleRepos();
  if (visible.some(item => item.fullName === previousRepo) && snapshot) return;
  const preferred = [...remembered.keys()].reverse().find(item => item.startsWith(target + '/'));
  const next = visible.find(item => item.fullName === preferred)
   ?? visible.find(item => item.fullName === 'annouimo-web/website') ?? visible[0];
  snapshot = baseline = undefined;
  difference = undefined; repo = ''; tracked = ''; tip = '';
  branches = []; roots = []; path = [];
  if (next) await browseRepository(next.fullName, isCurrent);
 }

 async function openCommit(commit: string, isCurrent: () => boolean) {
  const next = await core.open(repo, commit);
  if (isCurrent()) install(next, tracked, tip, current()?.path ?? '');
 }

 const dialog = $<HTMLDialogElement>('[data-panel]');
 const panelBody = $('[data-panel-body]');
 function panel(title: string) {
  $('#reader-panel-title').textContent = title;
  panelBody.replaceChildren();
  if (!dialog.open) dialog.showModal();
  return panelBody;
 }
 function field(label: string, placeholder = '', type = 'text') {
  const wrapper = document.createElement('label');
  wrapper.textContent = label;
  const input = document.createElement('input');
  input.type = type;
  input.placeholder = placeholder;
  wrapper.append(input);
  return { wrapper, input };
 }
 function message(parent: HTMLElement, text: string) {
  const p = document.createElement('p');
  p.textContent = text;
  parent.append(p);
  return p;
 }
 function mutation(work: (isCurrent: () => boolean) => Promise<void>) {
  dialog.close();
  void run(work);
 }

 function showSettings() {
  const body = panel('Reader 设置');
  const { wrapper, input } = field('关注所有者', 'GitHub 组织或账户');
  const form = document.createElement('form');
  const add = button('关注', () => {});
  add.type = 'submit';
  const feedback = message(body, '');
  feedback.setAttribute('role', 'status');
  form.append(wrapper, add);
  body.prepend(form);
  form.onsubmit = async event => {
   event.preventDefault();
   const target = input.value.trim().toLowerCase();
   if (!/^[\w-]+$/.test(target)) { feedback.textContent = '请输入 GitHub 登录名。'; return; }
   add.disabled = true;
   try {
    await core.listRepositories(target);
    if (!form.isConnected || !dialog.open) return;
    if (!settings.owners.includes(target)) settings.owners.push(target);
    savePreferences(settings);
    mutation(active => browseOwner(target, active));
   } catch (error) { feedback.textContent = errorMessage(error); }
   finally { add.disabled = false; }
  };
  for (const item of settings.owners) {
   body.append(button('取消关注 ' + item, () => {
    settings.owners = settings.owners.filter(value => value !== item);
    if (settings.lastReading?.repo.startsWith(item + '/')) settings.lastReading = undefined;
    for (const name of remembered.keys()) if (name.startsWith(item + '/')) remembered.delete(name);
    savePreferences(settings);
    if (item !== owner) { render(); showSettings(); return; }
    mutation(async active => {
     if (settings.owners[0]) await browseOwner(settings.owners[0], active);
     else {
      owner = repo = tracked = tip = '';
      snapshot = baseline = undefined;
      difference = undefined;
      repos = []; branches = []; roots = []; path = [];
     }
    });
   }));
  }
  const archive = field('显示已归档仓库', '', 'checkbox');
  archive.input.checked = settings.archived;
  archive.input.onchange = () => {
   settings.archived = archive.input.checked;
   savePreferences(settings);
   mutation(active => browseOwner(owner, active));
  };
  if (owner) body.append(archive.wrapper, button('刷新仓库列表', () => mutation(active => browseOwner(owner, active, true))));
  const visible = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = '隐藏仓库 · ' + owner;
  visible.append(legend);
  for (const item of repos) {
   const hidden = field(item.fullName.split('/')[1], '', 'checkbox');
   hidden.input.checked = settings.hidden.includes(item.fullName);
   hidden.input.onchange = () => {
    settings.hidden = settings.hidden.filter(value => value !== item.fullName);
    if (hidden.input.checked) settings.hidden.push(item.fullName);
    savePreferences(settings);
    mutation(active => browseOwner(owner, active));
   };
   visible.append(hidden.wrapper);
  }
  if (repos.length) body.append(visible);
  const usage = message(body, '正在检查缓存占用…');
  const updateUsage = async () => {
   try { usage.textContent = '公开内容缓存 · ' + Math.ceil(await core.cache.usage() / 1024).toLocaleString() + ' KiB'; }
   catch { usage.textContent = '暂时无法读取缓存占用'; }
  };
  void updateUsage();
  const clear = (action: () => Promise<void>) => async () => {
   try { await action(); await updateUsage(); }
   catch (error) { feedback.textContent = errorMessage(error); }
  };
  body.append(button('清除全部缓存', clear(() => core.cache.clear())));
  if (repo) body.append(button('清除此仓库缓存', clear(() => core.cache.clearRepository(repo))));
 }

 function showSearch() {
  if (!snapshot) return;
  const fixed = snapshot;
  const body = panel('路径搜索');
  const { wrapper, input } = field('文件名或路径');
  const results = document.createElement('div');
  results.className = 'reader-results';
  body.append(wrapper, results);
  input.oninput = () => {
   const hits = searchPaths(fixed, input.value);
   results.replaceChildren();
   if (input.value.trim()) message(results, hits.length + ' 项' + (hits.length > 100 ? ' · 显示前 100 项' : ''));
   for (const hit of hits.slice(0, 100)) results.append(button(hit.path, () => {
    if (followPath(hit.path)) dialog.close();
   }));
  };
  input.focus();
 }

 const baselineKey = () => repo + ':' + tracked;
 function showHistory() {
  if (!snapshot) return;
  const fixed = snapshot;
  const fixedRepo = repo;
  const start = tip || fixed.commit;
  const body = panel('版本 · ' + tracked);
  const feedback = message(body, '');
  feedback.setAttribute('role', 'status');
  const base = settings.baselines[baselineKey()];
  if (base) message(body, '比较基准 ' + base.slice(0, 12));
  body.append(
   button('返回分支最新提交', () => mutation(async active => {
    const latest = await core.resolveBranch(fixedRepo, tracked);
    if (!active()) return;
    tip = latest;
    await openCommit(latest, active);
   })),
   button('刷新分支列表', () => mutation(async active => {
    const latest = await core.listBranches(fixedRepo, true);
    if (!active()) return;
    branches = latest;
    tip = latest.find(item => item.name === tracked)?.commit ?? '';
    notice(tip ? '已刷新分支列表' : '追踪分支已移除，请选择其他分支。');
   })),
   button('将当前提交设为比较基准', () => {
    settings.baselines[baselineKey()] = fixed.commit;
    savePreferences(settings);
    baseline = undefined; changes = []; difference = undefined;
    render();
    showHistory();
   }),
  );
  if (base) body.append(
   button('查看净变化', () => void renderChanges(base)),
   button('移除比较基准', () => {
    delete settings.baselines[baselineKey()];
    savePreferences(settings);
    baseline = undefined; changes = []; difference = undefined;
    render();
    showHistory();
   }),
  );

  const form = document.createElement('form');
  const { wrapper, input } = field('提交 SHA', '40 位 Git SHA');
  const submit = button('打开提交', () => {});
  submit.type = 'submit';
  input.required = true;
  input.pattern = '[a-fA-F0-9]{40}';
  form.append(wrapper, submit);
  form.onsubmit = event => {
   event.preventDefault();
   mutation(active => openCommit(input.value.trim(), active));
  };
  body.append(form);
  const history = document.createElement('div');
  history.className = 'reader-results';
  let page: number | undefined = 1;
  const more = button('加载提交历史', async () => {
   if (!page) return;
   more.disabled = true;
   try {
    const result = await core.listCommits(fixedRepo, start, page);
    if (!more.isConnected) return;
    for (const commit of result.commits) {
     history.append(button(commit.sha.slice(0, 7) + ' · ' + commit.message.split('\n')[0], () =>
      mutation(active => openCommit(commit.sha, active))));
    }
    page = result.next;
    more.textContent = '加载更多提交';
    more.hidden = !page;
   } catch (error) { feedback.textContent = errorMessage(error); }
   finally { more.disabled = false; }
  });
  body.append(history, more);
 }

 async function renderChanges(commit: string) {
  const body = panel('净变化');
  const fixed = snapshot;
  if (!fixed) return;
  const loading = message(body, '正在比较目录结构…');
  try {
   const before = await core.open(fixed.repository, commit);
   if (!loading.isConnected || !dialog.open || snapshot !== fixed) return;
   baseline = before;
   changes = compare(before, fixed);
   loading.textContent = before.commit.slice(0, 7) + ' → ' + fixed.commit.slice(0, 7) + ' · ' + changes.length + ' 项';
   const results = document.createElement('div');
   results.className = 'reader-results';
   const labels = { added: '新增', deleted: '删除', modified: '修改' };
   for (const change of changes) results.append(button(labels[change.type] + ' · ' + change.path, () => {
    if (change.after) followPath(change.path);
    difference = change;
    dialog.close();
    render(true);
   }));
   body.append(results);
  } catch (error) { loading.textContent = errorMessage(error); }
 }

 version.addEventListener('change', () => {
  const branch = branches.find(item => item.name === version.value);
  if (!branch) return;
  void run(async active => {
   const fixed = await core.open(repo, branch.commit);
   if (!active()) return;
   baseline = undefined;
   install(fixed, branch.name, branch.commit, current()?.path ?? '');
  });
 });
 repository.addEventListener('change', () => {
  const target = repository.value;
  void run(active => browseRepository(target, active));
 });
 organization.addEventListener('change', () => {
  const target = organization.value;
  void run(active => browseOwner(target, active));
 });
 $('[data-reset]').onclick = () => followPath('');
 $('[data-close]').onclick = close;
 $('[data-source]').onclick = () => { source = !source; drawFile(); };
 $('[data-wrap]').onclick = () => { wrap = !wrap; drawFile(); };
 $('[data-full]').onclick = () => { full = !full; render(true); };
 $('[data-diff]').onclick = () => {
  difference = difference ? undefined : changes.find(change => change.path === current()?.path);
  render(true);
 };
 $('[data-panel-close]').onclick = () => dialog.close();
 $('[data-settings-open]').onclick = showSettings;
 $('[data-history-open]').onclick = showHistory;
 $('[data-search-open]').onclick = showSearch;
 $('[data-check-update]').onclick = () => void run(async active => {
  const latest = await core.resolveBranch(repo, tracked);
  if (!active()) return;
  tip = latest;
  notice(latest === snapshot?.commit ? '当前已是分支最新提交。' : '发现可切换的分支提交。');
 });
 $('[data-accept-update]').onclick = () => void run(active => openCommit(tip, active));
 root.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || dialog.open || event.defaultPrevented) return;
  if (full) { full = false; render(true); }
  else close();
 });
 new ResizeObserver(() => {
  const width = stage.clientWidth;
  if (width === lastWidth) return;
  lastWidth = width;
  drawFile();
  drawNav(true);
 }).observe(stage);
 void customElements.whenDefined('ann-select').then(() => owner ? run(active => browseOwner(owner, active)) : render());
}
