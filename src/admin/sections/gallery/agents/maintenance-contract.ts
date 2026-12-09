export const kinds = ['workTypes', 'works', 'experiences', 'progressRecords', 'collections'] as const;
export type Kind = typeof kinds[number];
export type Entity = { id: string; [field: string]: unknown };
export type Delta = { kind: Kind; id: string; before: Entity | null; after: Entity | null };
export type Difference = {
  entities: Delta[];
  home: { before: string[]; after: string[] } | null;
  reinterpretedProgress: { id: string; value: number; oldUnit: string; newUnit: string }[];
};
type ReviewNames = Record<'workTypes' | 'works' | 'experiences', Entity[]>;
export interface Review {
  description: string;
  difference: Difference;
  before: ReviewNames;
  after: ReviewNames;
  confirmation: string;
}
export type Receipt = { commit: string; changed: boolean };
export interface Outcome {
  status: string;
  message?: string;
  conflicts?: string[];
  before?: Receipt;
  after?: Receipt;
}
