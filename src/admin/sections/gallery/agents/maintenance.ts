import { change, galleryPreview } from '../../../../shared/gallery/agents/api';
import { el, renderDifference } from './maintenance-render.ts';
import type { Outcome, Receipt, Review } from './maintenance-contract.ts';

const titles: Record<string,string> = {
  applied:'修改已完成', unchanged:'无需修改', 'invalid-plan':'校验失败', conflict:'存在冲突',
  'review-stale':'审核已过期', 'backup-failed':'执行前备份失败',
  'database-failed':'数据库未写入', 'database-unconfirmed':'执行结果未知',
  'applied-verification-failed':'修改已提交，写后验证失败', 'applied-backup-failed':'修改已完成，后备份失败',
};

export async function mountMaintenance(root:HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>('[data-'+name+']')!;
  const input = get<HTMLTextAreaElement>('plan'), file = get<HTMLInputElement>('file');
  const entry = get('entry'), reviewPanel = get('review'), result = get('result');
  const mock = galleryPreview ? await import('./maintenance-mock.ts') : null;
  let scenario: 'success' | 'conflict' | 'invalid' | 'stale' | 'before-failed' | 'after-failed' | 'unconfirmed' | 'unchanged' = 'success';
  let reviewed: { plan: unknown; review: Review; source: string } | null = null;
  let last: Outcome | null = null;
  let backupRepository: string | null = null;
  let baseCommit: string | undefined;
  let busy = false, errorText = '';
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('button')];
  function setBusy(value:boolean) {
    busy = value;
    for (const button of buttons) button.disabled = value;
    input.disabled = value; file.disabled = value;
    root.setAttribute('aria-busy', String(value));
  }
  function show(panel:HTMLElement) { entry.hidden = panel!==entry; reviewPanel.hidden = panel!==reviewPanel; result.hidden = panel!==result; }
  function reset(clear=false) {
    reviewed = null; last = null; errorText = '';
    if (clear) input.value = '';
    show(entry); input.focus();
  }
  function receipt(parent:HTMLElement,label:string,commit:string) {
    const line = el('p', label + ' · ', 'meta');
    if (backupRepository && /^[a-f0-9]{40}$/.test(commit) && !mock) {
      const anchor = document.createElement('a');
      anchor.href = 'https://github.com/' + backupRepository + '/commit/' + commit;
      anchor.textContent = commit.slice(0, 8);
      anchor.target = '_blank'; anchor.rel = 'noopener noreferrer';
      line.append(anchor);
    } else line.append(commit.slice(0, 8) + (mock ? '（模拟提交，不存在真实链接）' : ''));
    parent.append(line);
  }
  function finish(outcome: Outcome) {
    last = outcome;
    const { status, before, after, conflicts } = outcome;
    const message = outcome.message ?? ({
      applied: '修改已完成，执行前后备份均已核实。', unchanged: '没有需要执行的变化。',
    }[status] ?? '请查看当前数据。');
    get('result-title').textContent = titles[status] ?? status;
    get('result-message').textContent = message;
    if (conflicts?.length) {
      const list = el('ul');
      for (const conflict of conflicts) list.append(el('li',conflict));
      get('result-message').append(list);
    }
    const receipts = get('receipts'); receipts.replaceChildren();
    if (before) receipt(receipts,'执行前备份',before.commit);
    if (after) receipt(receipts,'执行后备份',after.commit);
    const isError = !['applied','unchanged'].includes(status);
    errorText = isError ? JSON.stringify({status,message,baseCommit,conflicts, before:before?.commit},null,2) : '';
    get('copy').hidden = !isError; get('copy').textContent = '复制错误信息';
    get('retry').hidden = status !== 'applied-backup-failed';
    get('next').textContent = isError ? '返回录入' : '完成';
    show(result); result.focus();
  }
  async function backup(): Promise<Receipt> {
    if (mock) return mock.backupMock();
    const data = await change<Receipt>('backup');
    backupRepository = data.backupRepository ?? null;
    return data.result;
  }

  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-example]')) button.onclick = () => {
    if (busy || !mock) return;
    scenario = button.dataset.example as typeof scenario;
    reset(); input.value = JSON.stringify(mock.example(scenario),null,2);
  };
  input.addEventListener('input', () => { reviewed = null; });
  setBusy(false);
  const copyGuide = get<HTMLButtonElement>('copy-guide');
  let guideFeedback = 0;
  copyGuide.addEventListener('click', async () => {
    window.clearTimeout(guideFeedback);
    const fallback = get('guide-fallback');
    try {
      await navigator.clipboard.writeText(get<HTMLAnchorElement>('guide-link').href);
      fallback.hidden = true;
      copyGuide.textContent = '已复制';
      guideFeedback = window.setTimeout(() => { copyGuide.textContent = '复制维护约定链接'; }, 1800);
    } catch {
      copyGuide.textContent = '复制维护约定链接';
      fallback.hidden = false;
    }
  });
  get('import').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    if (busy || !file.files?.[0]) return;
    const selected = file.files[0];
    setBusy(true);
    try {
      if (selected.size > 1024 * 1024) throw new Error('文件超过 1 MiB。');
      input.value = await selected.text();
      scenario = 'success'; reviewed = null; show(entry);
    } catch (error) { finish({ status:'invalid-plan',message:(error as Error).message }); }
    finally { file.value = ''; setBusy(false); }
  });
  get('preview').addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    try {
      const source = input.value, plan = JSON.parse(source);
      baseCommit = typeof plan?.baseCommit === 'string' ? plan.baseCommit : undefined;
      let review: Review;
      if (mock) review = mock.previewMock(plan,scenario);
      else {
        const { result: response } = await change<({ status:'review' } & Omit<Review,'description'>) | Outcome>('preview', plan);
        if (!('difference' in response)) { finish(response); return; }
        review = { ...response, description: plan.description };
      }
      renderDifference(get('difference'),review);
      reviewed = { plan, review, source };
      get('description').textContent = review.description;
      const deltas = review.difference.entities;
      get('summary').textContent = '新增 ' + deltas.filter(x=>!x.before).length + ' 项 · 修改 ' +
        (deltas.filter(x=>x.before&&x.after).length+Number(!!review.difference.home)) +
        ' 项 · 删除 ' + deltas.filter(x=>!x.after).length + ' 项';
      show(reviewPanel); get('description').setAttribute('tabindex','-1'); get('description').focus();
    } catch (error) {
      reviewed = null;
      finish({ status: mock && scenario==='conflict'?'conflict':'invalid-plan', message:(error as Error).message });
    } finally { setBusy(false); }
  });
  get('return').addEventListener('click', () => reset());
  get('next').addEventListener('click', () => { const clear = last?.status === 'applied' || last?.status === 'unchanged'; scenario = 'success'; reset(clear); });
  get('confirm').addEventListener('click', async () => {
    if (busy || !reviewed) return;
    const { plan, review, source } = reviewed;
    reviewed = null;
    if (input.value !== source) { finish({status:'review-stale',message:'内容已变动，请重新预览。'}); return; }
    setBusy(true);
    try {
      if (mock) {
        const r = await mock.confirmMock(review,scenario);
        finish({ ...r, before: r.before ? { commit:r.before,changed:false } : undefined,
          after: r.after ? { commit:r.after,changed:true } : undefined });
      } else {
        const data = await change<Outcome>('confirm', plan, review.confirmation);
        backupRepository = data.backupRepository ?? null;
        finish(data.result);
      }
    } catch (error) {
      finish({ status:'database-unconfirmed',message:'无法确认执行结果。请核查当前数据：' + (error as Error).message });
    } finally { setBusy(false); }
  });
  get('backup').addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    const output = get('backup-result');
    output.hidden = false; output.textContent = mock ? '正在模拟备份…' : '正在备份…';
    try {
      const r = await backup();
      output.replaceChildren();
      receipt(output,mock?'模拟备份成功':r.changed?'备份成功':'已有快照一致',r.commit);
    } catch (error) { output.textContent = (error as Error).message; }
    finally { setBusy(false); }
  });
  get('retry').addEventListener('click', async () => {
    if (busy || last?.status !== 'applied-backup-failed') return;
    const before = last.before;
    setBusy(true);
    try { finish({ status:'applied',message:'修改已完成，后备份重试成功。',before,after:await backup() }); }
    catch (error) { finish({status:'applied-backup-failed',message:(error as Error).message,before}); }
    finally { setBusy(false); }
  });
  get('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(errorText); get('copy').textContent = '已复制'; }
    catch { get('result-message').append(el('pre',errorText)); }
  });
}
