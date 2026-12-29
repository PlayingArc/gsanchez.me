import { demoRows } from './demo-seed';
import type { Kind } from './types';

/**
 * The demo's stand-in for the phone's SQLite database: the same functions, kept in memory. It starts
 * from an invented athlete and forgets everything on reload.
 */
export interface Row { kind: Kind; id: string; data: unknown; updatedAt: number; deleted: boolean }

const records = new Map<string, Row>();
const meta = new Map<string, string>();
const put = (rows: Row[]) => rows.forEach((r) => records.set(`${r.kind}:${r.id}`, r));

export async function openDb() {
  put(demoRows(Date.now()));
}
export const loadAll = () => [...records.values()].filter((r) => !r.deleted);
export const loadDirty = (_limit: number): Row[] => [];
export const writeLocal = put;
export function finishSync(_sent: Row[], received: Row[], cursor: number) {
  put(received);
  setMeta('cursor', String(cursor));
}
export const getMeta = (key: string) => meta.get(key) ?? null;
export const setMeta = (key: string, value: string) => { meta.set(key, value); };
