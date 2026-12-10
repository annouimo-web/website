import { galleryPreview, readHome, readWork, readLibrary, readCollection, type Overview } from '../../../../shared/gallery/agents/api.ts';

export async function loadView(scope: 'home' | 'work' | 'library' | 'collection', id = ''): Promise<Overview> {
  if (!galleryPreview) {
    switch (scope) {
      case 'home': return readHome();
      case 'work': return readWork(id);
      case 'library': return readLibrary();
      case 'collection': return readCollection(id);
    }
  }
  const { readDemoWorks, browserDemoStore } = await import('../../../../shared/gallery/agents/demo-store.ts');
  const demo = readDemoWorks();
  return {
    workTypes: [...new Set(demo.map(work => work.type))].map(name => ({ id: name, name })),
    works: demo.map(({ id, title, type, creator, year, progressScale }) => ({ id, title, typeId: type, creator, releaseYear: year, progressScale })),
    experiences: demo.flatMap(work => work.experiences.map(e => ({
      id: work.id + '/' + e.startedAt, workId: work.id, startedAt: e.startedAt,
      completedAt: e.completedAt, completed: e.completedAt !== null,
    }))).sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? '') || a.id.localeCompare(b.id)),
    progressRecords: demo.flatMap(work => work.experiences.flatMap(e => e.records.map((r, i) => ({
      ...r, id: work.id + '/' + e.startedAt + '/' + i, experienceId: work.id + '/' + e.startedAt,
    })))).sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? '') || a.id.localeCompare(b.id)),
    home: { workIds: demo.filter(work => work.inHome).map(work => work.id) },
    collections: browserDemoStore().collections(),
  };
}

export function describeWorks(data: Overview) {
  const types = new Map(data.workTypes.map(({ id, name }) => [id, name]));
  const experiences = Map.groupBy(data.experiences, experience => experience.workId);
  const records = Map.groupBy(data.progressRecords, record => record.experienceId);
  return data.works.map(work => ({
    ...work, type: types.get(work.typeId) ?? work.typeId, year: work.releaseYear,
    inHome: data.home.workIds.includes(work.id),
    // Gallery orders its management facts the same way as the public directory.
    experiences: (experiences.get(work.id) ?? []).map(experience => ({
      ...experience,
      records: records.get(experience.id) ?? [],
    })),
  }));
}
export type ViewWork = ReturnType<typeof describeWorks>[number];
