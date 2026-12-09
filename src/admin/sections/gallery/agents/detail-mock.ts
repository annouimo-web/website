import { readDemoWorks } from '../../../../shared/gallery/agents/demo-store.ts';

export function mockDetail(id: string) { return readDemoWorks().find(work=>work.id===id); }
export function mockLibrary() {
  return readDemoWorks().map(({id,title,type,creator,year,experiences}) => ({
    id,title,type,creator,year,experiences: experiences.map(({completedAt}) => ({completedAt})),
  }));
}
export function mockHome() { return readDemoWorks().filter(work=>work.inHome); }
