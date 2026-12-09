import type { Commit } from '@annouimo-web/reader';

export type Edge = { from: number; to: number; parent: string; missing: boolean };
export type GraphRow = {
  commit: Commit; lane: number; incoming: boolean;
  continuing: number[]; edges: Edge[];
};
export type GraphLayout = { rows: GraphRow[]; lanes: number };

/** Topological order, then date among independent commits. Never infer parents from dates. */
export function layoutGraph(input: readonly Commit[]): GraphLayout {
  const commits = new Map(input.map(commit => [commit.sha, commit]));
  const children = new Map([...commits.keys()].map(sha => [sha, 0]));
  const order = new Map([...commits.keys()].map((sha, i) => [sha, i]));
  for (const commit of commits.values()) {
    for (const parent of new Set(commit.parents)) {
      if (children.has(parent)) children.set(parent, children.get(parent)! + 1);
    }
  }
  const time = (commit: Commit) => Date.parse(commit.date ?? '') || 0;
  const ready = [...commits.values()].filter(commit => children.get(commit.sha) === 0);
  const sorted: Commit[] = [];
  while (ready.length) {
    ready.sort((a,b) => time(b)-time(a) || order.get(a.sha)!-order.get(b.sha)!);
    const commit = ready.shift()!;
    sorted.push(commit);
    for (const parent of new Set(commit.parents)) {
      if (!children.has(parent)) continue;
      const count = children.get(parent)! - 1;
      children.set(parent,count);
      if (!count) ready.push(commits.get(parent)!);
    }
  }
  if (sorted.length !== commits.size) throw new Error('Invalid commit graph: cycle');

  // Each active lane points to a particular unrendered parent SHA, not a branch name.
  // A missing parent is a dashed boundary edge, never a fabricated commit.
  const active: (string | undefined)[] = [];
  const rows: GraphRow[] = [];
  let lanes = 1;
  const free = (reserved = new Set<number>()) => {
    let lane = 0;
    while (active[lane] !== undefined || reserved.has(lane)) lane++;
    return lane;
  };
  for (const commit of sorted) {
    const previous = active.indexOf(commit.sha);
    const incoming = previous >= 0;
    const lane = incoming ? previous : free();
    const continuing = active.flatMap((sha,i) => sha !== undefined && i!==lane ? [i] : []);
    active[lane] = undefined;
    const edges: Edge[] = [];
    const reserved = new Set<number>();
    for (const [i,parent] of [...new Set(commit.parents)].entries()) {
      const missing = !commits.has(parent);
      const existing = missing ? -1 : active.indexOf(parent);
      const target = existing >= 0 ? existing :
        i===0 && active[lane]===undefined && !reserved.has(lane) ? lane : free(reserved);
      if (missing) reserved.add(target);
      else active[target]=parent;
      edges.push({from:lane,to:target,parent,missing});
    }
    lanes = Math.max(lanes,lane+1,active.length,...edges.map(edge=>edge.to+1));
    rows.push({commit,lane,incoming,continuing,edges});
    while (active.length && active.at(-1)===undefined) active.pop();
  }
  return {rows,lanes};
}
