import { change, readOverview, type ProgressRecord } from '../../../../shared/gallery/agents/api';

export function remoteProgressHistory(experienceId: string, initial: ProgressRecord[]) {
  let latest = initial;
  const records: ProgressRecord[] = [];
  return {
    records,
    current: () => latest[0]?.progress ?? 0,
    async record(position: number) {
      const { result } = await change<ProgressRecord | null>('progress', experienceId, position);
      if (!result) return false;
      latest = [result, ...latest];
      records.push(result);
      return true;
    },
    async undo() {
      const record = records.at(-1);
      if (!record) return;
      await change('undo', experienceId, record.id);
      records.pop();
      latest = latest.filter(item => item.id !== record.id);
      try {
        const data = await readOverview();
        latest = data.progressRecords.filter(r => r.experienceId === experienceId).sort((a, b) =>
          (b.occurredAt ?? '').localeCompare(a.occurredAt ?? '') || a.id.localeCompare(b.id));
      } catch {
        // The undo is confirmed. Keep the last locally known preceding record.
      }
      return record;
    },
  };
}
