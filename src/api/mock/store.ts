import type { AgentChange, Db, ID, Patch, Settings, TableName, Tables } from '../../domain/types';
import type { DbEvent } from '../types';
import { mockNow } from './clock';
import { emptyDb, seedDb } from './seed';

const KEY = 'cde.db.v10';

export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

/** Collects writes. The first touch of each row snapshots its before-state, which is the undo patch. */
export class Tx {
  readonly patches: Patch[] = [];
  private seen = new Set<string>();
  constructor(readonly db: Db) {}

  get<T extends TableName>(table: T, id: ID): Tables[T] | undefined {
    return this.db[table][id] as Tables[T] | undefined;
  }
  must<T extends TableName>(table: T, id: ID): Tables[T] {
    const row = this.get(table, id);
    if (!row) throw new Error("Couldn't find that. It may have been removed.");
    return row;
  }
  put<T extends TableName>(table: T, id: ID, row: Tables[T]) {
    this.track(table, id);
    (this.db[table] as Record<ID, Tables[T]>)[id] = row;
  }
  update<T extends TableName>(table: T, id: ID, patch: Partial<Tables[T]>) {
    this.put(table, id, { ...this.must(table, id), ...patch });
  }
  remove(table: TableName, id: ID) {
    this.track(table, id);
    Reflect.deleteProperty(this.db[table], id);
  }
  /** For the agent: a settings change with an undo patch, like any row. The user's own edits set `db.settings` directly. */
  putSettings<K extends 'strategy' | 'voice'>(key: K, value: Settings[K]) {
    this.track('settings', key);
    this.db.settings = { ...this.db.settings, [key]: value };
  }
  private track(table: Patch['table'], id: ID) {
    const key = `${table}:${id}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.patches.push({ table, id, before: structuredClone((this.db[table] as unknown as Record<ID, unknown>)[id] ?? null) });
  }
}

function applyPatches(db: Db, patches: Patch[]) {
  for (const p of [...patches].reverse()) {
    const table = db[p.table] as unknown as Record<ID, unknown>;
    if (p.before === null) Reflect.deleteProperty(table, p.id);
    else table[p.id] = p.before;
  }
}

export type ChangeMeta = Pick<AgentChange, 'tool' | 'summary' | 'detail' | 'target'>;
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/**
 * Saved data with the right version number but an older shape (saved while the app was being
 * changed) would crash a screen. A quick look at the parts that changed most; if they don't
 * match, the seed is used instead.
 */
function looksCurrent(db: Db) {
  return (
    !!db.settings?.voice && !!db.settings.phone && !('plans' in db) &&
    Object.values(db.ideas ?? {}).every((i) => typeof i.notes === 'string' && !('formats' in i) && Array.isArray(i.brief?.prep)) &&
    Object.values(db.pieces ?? {}).every((p) => !!p.ideaId) &&
    Object.values(db.scripts ?? {}).every((sc) => Array.isArray(sc.blocks)) &&
    Object.values(db.messages ?? {}).every((m) => m.choice?.kind !== 'overload' || Array.isArray(m.choice.weeks))
  );
}

export function createStore(storage?: Storage, initial: 'seed' | 'empty' = 'seed') {
  const load = (): Db | undefined => {
    try {
      const raw = storage?.getItem(KEY);
      const db = raw ? (JSON.parse(raw) as Db) : undefined;
      return db?.meta?.version === 10 && looksCurrent(db) ? db : undefined;
    } catch {
      return undefined;
    }
  };

  let db: Db = load() ?? (initial === 'empty' ? emptyDb() : seedDb());
  let saved = true;
  /** What time it is for this data. Shared code asks the store, never a clock, so real work can't get the demo's date. */
  const now = () => mockNow();
  const listeners = new Set<(e: DbEvent) => void>();

  const save = () => {
    try {
      storage?.setItem(KEY, JSON.stringify(db));
      saved = true;
    } catch {
      // ponytail: a full or blocked localStorage only loses persistence, the session keeps working
      saved = false;
    }
  };
  /**
   * Every write starts from the latest saved data, so another window's write a moment ago (before its
   * `storage` event arrives) isn't lost. Not when our own last save failed: then memory is the newest.
   */
  const fresh = () => {
    if (saved) db = load() ?? db;
  };
  const emit = (e: DbEvent) => listeners.forEach((l) => l(e));

  /**
   * Runs `fn` as one write. With `change`, the agent made it: an AgentChange with the
   * undo patches is recorded. If `fn` throws, every row it touched is put back.
   */
  function write<R>(fn: (tx: Tx) => R, change?: ChangeMeta): { result: R; change?: AgentChange } {
    fresh();
    const tx = new Tx(db);
    let result: R;
    try {
      result = fn(tx);
    } catch (err) {
      applyPatches(db, tx.patches);
      throw err;
    }
    let record: AgentChange | undefined;
    if (change) {
      const after = (p: Patch) => structuredClone((db[p.table] as unknown as Record<ID, unknown>)[p.id] ?? null);
      record = { ...change, id: newId('ch'), at: now(), undo: tx.patches.map((p) => ({ ...p, after: after(p) })), undone: false };
      db.changes[record.id] = record;
    }
    save();
    emit({ type: 'changed' });
    return { result, change: record };
  }

  /**
   * Restores the state before an agent change. Refuses if a later change touched the same rows, a row
   * it changed was removed since, or it made an idea that something has been made from since.
   */
  function undo(id: ID) {
    fresh();
    const all = Object.values(db.changes);
    const index = all.findIndex((c) => c.id === id);
    const change = all[index];
    if (!change) throw new Error("Couldn't find that change.");
    if (change.undone) return;
    const keys = new Set(change.undo.map((p) => `${p.table}:${p.id}`));
    const later = all.slice(index + 1).find((c) => !c.undone && c.undo.some((p) => keys.has(`${p.table}:${p.id}`)));
    if (later) throw new Error(`A later change touched the same thing. Undo that one first: ${later.summary}.`);
    // ponytail: agent tools never remove rows, so a row that had a before-state and is gone now was
    // removed by the user since. If a tool ever removes rows, record after-states to tell the two apart.
    if (change.undo.some((p) => p.before !== null && !(p.id in db[p.table]))) throw new Error("Something this changed has since been removed, so it can't be undone.");
    // Pieces point at their idea; taking away an idea something was made from would orphan them.
    const madeIdeas = new Set(change.undo.filter((p) => p.table === 'ideas' && p.before === null).map((p) => p.id));
    if (Object.values(db.pieces).some((p) => madeIdeas.has(p.ideaId))) throw new Error("Something was made from this idea since, so it can't be undone.");
    // The user's own edits since win: Undo never quietly throws them away. (Older receipts have no `after`.)
    const current = (p: Patch) => JSON.stringify((db[p.table] as unknown as Record<ID, unknown>)[p.id] ?? null);
    if (change.undo.some((p) => p.after !== undefined && current(p) !== JSON.stringify(p.after))) {
      throw new Error("You've changed this since, so Undo would lose your edits. Change or remove it by hand instead.");
    }
    applyPatches(db, change.undo);
    db.changes[id] = { ...change, undone: true };
    save();
    emit({ type: 'changed' });
  }

  function reset(mode: 'seed' | 'empty') {
    db = mode === 'seed' ? seedDb() : emptyDb();
    save();
    emit({ type: 'changed' });
  }

  /** Picks up what another window saved. Does nothing if nothing valid is saved. */
  function reload() {
    const saved = load();
    if (!saved) return;
    db = saved;
    emit({ type: 'changed' });
  }
  // Another window saving fires `storage` here (never in the window that saved).
  if (storage && typeof window !== 'undefined') window.addEventListener('storage', (e) => e.key === KEY && reload());

  return {
    read: () => db,
    now,
    reload,
    snapshot: () => structuredClone(db),
    write,
    undo,
    reset,
    emit,
    subscribe(l: (e: DbEvent) => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

export type Store = ReturnType<typeof createStore>;
