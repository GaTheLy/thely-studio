import Database from 'better-sqlite3';
import { eq, sql } from 'drizzle-orm';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AgentChange,
  ChatMessage,
  Db,
  Find,
  ID,
  Idea,
  IdeaList,
  Output,
  Patch,
  Piece,
  Result,
  Script,
  Settings,
  Shot,
  TableName,
  Tables,
  Task,
  Topic,
  VoiceExample,
  WorkBlock,
} from '../../../src/domain/types';
import type { DbEvent } from '../../../src/api/types';
import { mockNow } from '../../../src/api/mock/clock';
import { emptyDb, seedDb } from '../../../src/api/mock/seed';
import { newId, Tx, type ChangeMeta, type Store } from '../../../src/api/mock/store';
import { localIsoDateTime } from '../clock';
import * as schema from './schema';

const TABLE_NAMES: TableName[] = [
  'pieces',
  'outputs',
  'blocks',
  'scripts',
  'shots',
  'topics',
  'finds',
  'tasks',
  'results',
  'messages',
  'ideas',
  'ideaLists',
  'voiceExamples',
];

function resolveMigrationsFolder(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const unpackedDir = currentDir.replace('app.asar', 'app.asar.unpacked');
  const candidates = [
    join(unpackedDir, 'migrations'),
    join(unpackedDir, '../../electron/main/db/migrations'),
    join(currentDir, 'migrations'),
    join(currentDir, '../../electron/main/db/migrations'),
    join(process.cwd(), 'electron/main/db/migrations'),
  ];
  for (const dir of candidates) {
    if (existsSync(join(dir, 'meta/_journal.json'))) return dir;
  }
  throw new Error(`Could not locate Drizzle migrations folder. Checked: ${candidates.join(', ')}`);
}

function applyPatches(db: Db, patches: Patch[]) {
  for (const p of [...patches].reverse()) {
    const table = db[p.table] as Record<ID, unknown>;
    if (p.before === null) Reflect.deleteProperty(table, p.id);
    else table[p.id] = p.before;
  }
}

export type DrizzleDb = BetterSQLite3Database<typeof schema>;

function upsertRow(orm: DrizzleDb, table: TableName, id: ID, row: unknown) {
  const data = JSON.stringify(row);
  switch (table) {
    case 'pieces': {
      const r = row as Piece;
      orm.insert(schema.pieces).values({ id, ideaId: r.ideaId, stage: r.stage, format: r.format, data })
        .onConflictDoUpdate({ target: schema.pieces.id, set: { ideaId: r.ideaId, stage: r.stage, format: r.format, data } })
        .run();
      return;
    }
    case 'outputs': {
      const r = row as Output;
      const scheduledAt = r.scheduledAt ?? null;
      orm.insert(schema.outputs).values({ id, pieceId: r.pieceId, platform: r.platform, status: r.status, scheduledAt, data })
        .onConflictDoUpdate({ target: schema.outputs.id, set: { pieceId: r.pieceId, platform: r.platform, status: r.status, scheduledAt, data } })
        .run();
      return;
    }
    case 'blocks': {
      const r = row as WorkBlock;
      orm.insert(schema.blocks).values({ id, pieceId: r.pieceId, date: r.date, data })
        .onConflictDoUpdate({ target: schema.blocks.id, set: { pieceId: r.pieceId, date: r.date, data } })
        .run();
      return;
    }
    case 'scripts': {
      orm.insert(schema.scripts).values({ id, data })
        .onConflictDoUpdate({ target: schema.scripts.id, set: { data } })
        .run();
      return;
    }
    case 'shots': {
      const r = row as Shot;
      orm.insert(schema.shots).values({ id, pieceId: r.pieceId, data })
        .onConflictDoUpdate({ target: schema.shots.id, set: { pieceId: r.pieceId, data } })
        .run();
      return;
    }
    case 'topics': {
      orm.insert(schema.topics).values({ id, data })
        .onConflictDoUpdate({ target: schema.topics.id, set: { data } })
        .run();
      return;
    }
    case 'finds': {
      const r = row as Find;
      const topicId = r.topicId ?? null;
      orm.insert(schema.finds).values({ id, topicId, data })
        .onConflictDoUpdate({ target: schema.finds.id, set: { topicId, data } })
        .run();
      return;
    }
    case 'tasks': {
      const r = row as Task;
      const done = r.done ? 1 : 0;
      const due = r.due ?? null;
      orm.insert(schema.tasks).values({ id, pieceId: r.pieceId, done, due, data })
        .onConflictDoUpdate({ target: schema.tasks.id, set: { pieceId: r.pieceId, done, due, data } })
        .run();
      return;
    }
    case 'results': {
      const r = row as Result;
      orm.insert(schema.results).values({ id, enteredAt: r.enteredAt, data })
        .onConflictDoUpdate({ target: schema.results.id, set: { enteredAt: r.enteredAt, data } })
        .run();
      return;
    }
    case 'messages': {
      const r = row as ChatMessage;
      orm.insert(schema.messages).values({ id, thread: r.thread, at: r.at, data })
        .onConflictDoUpdate({ target: schema.messages.id, set: { thread: r.thread, at: r.at, data } })
        .run();
      return;
    }
    case 'ideas': {
      const r = row as Idea;
      const pillarId = r.pillarId ?? null;
      orm.insert(schema.ideas).values({ id, pillarId, data })
        .onConflictDoUpdate({ target: schema.ideas.id, set: { pillarId, data } })
        .run();
      return;
    }
    case 'ideaLists': {
      orm.insert(schema.ideaLists).values({ id, data })
        .onConflictDoUpdate({ target: schema.ideaLists.id, set: { data } })
        .run();
      return;
    }
    case 'voiceExamples': {
      const r = row as VoiceExample;
      const pillarId = r.pillarId ?? null;
      orm.insert(schema.voiceExamples).values({ id, pieceId: r.pieceId, format: r.format, pillarId, kind: r.kind, data })
        .onConflictDoUpdate({ target: schema.voiceExamples.id, set: { pieceId: r.pieceId, format: r.format, pillarId, kind: r.kind, data } })
        .run();
      return;
    }
  }
}

function deleteRow(orm: DrizzleDb, table: TableName, id: ID) {
  switch (table) {
    case 'pieces': orm.delete(schema.pieces).where(eq(schema.pieces.id, id)).run(); return;
    case 'outputs': orm.delete(schema.outputs).where(eq(schema.outputs.id, id)).run(); return;
    case 'blocks': orm.delete(schema.blocks).where(eq(schema.blocks.id, id)).run(); return;
    case 'scripts': orm.delete(schema.scripts).where(eq(schema.scripts.id, id)).run(); return;
    case 'shots': orm.delete(schema.shots).where(eq(schema.shots.id, id)).run(); return;
    case 'topics': orm.delete(schema.topics).where(eq(schema.topics.id, id)).run(); return;
    case 'finds': orm.delete(schema.finds).where(eq(schema.finds.id, id)).run(); return;
    case 'tasks': orm.delete(schema.tasks).where(eq(schema.tasks.id, id)).run(); return;
    case 'results': orm.delete(schema.results).where(eq(schema.results.id, id)).run(); return;
    case 'messages': orm.delete(schema.messages).where(eq(schema.messages.id, id)).run(); return;
    case 'ideas': orm.delete(schema.ideas).where(eq(schema.ideas.id, id)).run(); return;
    case 'ideaLists': orm.delete(schema.ideaLists).where(eq(schema.ideaLists.id, id)).run(); return;
    case 'voiceExamples': orm.delete(schema.voiceExamples).where(eq(schema.voiceExamples.id, id)).run(); return;
  }
}

function upsertChange(orm: DrizzleDb, change: AgentChange) {
  const data = JSON.stringify(change);
  const undone = change.undone ? 1 : 0;
  orm.insert(schema.agentChanges).values({ id: change.id, at: change.at, tool: change.tool, undone, data })
    .onConflictDoUpdate({ target: schema.agentChanges.id, set: { at: change.at, tool: change.tool, undone, data } })
    .run();
}

function upsertState(orm: DrizzleDb, key: 'settings' | 'meta', value: unknown) {
  const data = JSON.stringify(value);
  orm.insert(schema.appState).values({ key, data })
    .onConflictDoUpdate({ target: schema.appState.key, set: { data } })
    .run();
}

function writeFullDb(orm: DrizzleDb, next: Db) {
  orm.delete(schema.pieces).run();
  orm.delete(schema.outputs).run();
  orm.delete(schema.blocks).run();
  orm.delete(schema.scripts).run();
  orm.delete(schema.shots).run();
  orm.delete(schema.topics).run();
  orm.delete(schema.finds).run();
  orm.delete(schema.tasks).run();
  orm.delete(schema.results).run();
  orm.delete(schema.messages).run();
  orm.delete(schema.ideas).run();
  orm.delete(schema.ideaLists).run();
  orm.delete(schema.voiceExamples).run();
  orm.delete(schema.agentChanges).run();
  orm.delete(schema.appState).run();

  for (const table of TABLE_NAMES) {
    for (const [id, row] of Object.entries(next[table])) {
      upsertRow(orm, table, id, row);
    }
  }
  for (const change of Object.values(next.changes)) {
    upsertChange(orm, change);
  }
  upsertState(orm, 'settings', next.settings);
  upsertState(orm, 'meta', next.meta);
}

function loadTable<T>(orm: DrizzleDb, tbl: typeof schema.pieces | typeof schema.outputs | typeof schema.blocks | typeof schema.scripts | typeof schema.shots | typeof schema.topics | typeof schema.finds | typeof schema.tasks | typeof schema.results | typeof schema.messages | typeof schema.ideas | typeof schema.ideaLists | typeof schema.voiceExamples): Record<ID, T> {
  const rows = orm.select({ id: tbl.id, data: tbl.data }).from(tbl).orderBy(sql`rowid ASC`).all();
  const out: Record<ID, T> = {};
  for (const r of rows) {
    out[r.id] = JSON.parse(r.data) as T;
  }
  return out;
}

function loadFullDb(orm: DrizzleDb): Db | undefined {
  const stateRows = orm.select().from(schema.appState).all();
  const settingsRow = stateRows.find((r) => r.key === 'settings');
  const metaRow = stateRows.find((r) => r.key === 'meta');
  if (!settingsRow || !metaRow) return undefined;

  const changeRows = orm
    .select({ id: schema.agentChanges.id, data: schema.agentChanges.data })
    .from(schema.agentChanges)
    .orderBy(sql`rowid ASC`)
    .all();
  const changes: Record<ID, AgentChange> = {};
  for (const r of changeRows) {
    changes[r.id] = JSON.parse(r.data) as AgentChange;
  }

  return {
    pieces: loadTable<Piece>(orm, schema.pieces),
    outputs: loadTable<Output>(orm, schema.outputs),
    blocks: loadTable<WorkBlock>(orm, schema.blocks),
    scripts: loadTable<Script>(orm, schema.scripts),
    shots: loadTable<Shot>(orm, schema.shots),
    topics: loadTable<Topic>(orm, schema.topics),
    finds: loadTable<Find>(orm, schema.finds),
    tasks: loadTable<Task>(orm, schema.tasks),
    results: loadTable<Result>(orm, schema.results),
    messages: loadTable<ChatMessage>(orm, schema.messages),
    ideas: loadTable<Idea>(orm, schema.ideas),
    ideaLists: loadTable<IdeaList>(orm, schema.ideaLists),
    voiceExamples: loadTable<VoiceExample>(orm, schema.voiceExamples),
    changes,
    settings: JSON.parse(settingsRow.data) as Settings,
    meta: JSON.parse(metaRow.data) as Db['meta'],
  };
}

export interface SqliteStore extends Store {
  readonly orm: DrizzleDb;
  getAgentSession(thread: string, provider: string): string | undefined;
  setAgentSession(thread: string, provider: string, sessionId: string): void;
  clearAgentSession(thread: string): void;
  clearAgentSessions(): void;
  close(): void;
}

/**
 * SQLite-backed Store implementing the exact Phase 1 Store contract.
 * Every write, receipt, Undo, and reset runs inside one atomic SQLite transaction.
 */
export function createSqliteStore(dbPath: string, initial: 'seed' | 'empty' = 'empty'): SqliteStore {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const sqlite = new Database(dbPath);
  if (dbPath !== ':memory:') {
    sqlite.pragma('journal_mode = WAL');
  }
  const orm = drizzle(sqlite, { schema });
  migrate(orm, { migrationsFolder: resolveMigrationsFolder() });

  let db: Db;
  const loaded = loadFullDb(orm);
  if (loaded) {
    db = loaded;
  } else {
    db = initial === 'seed' ? seedDb() : emptyDb();
    sqlite.transaction(() => writeFullDb(orm, db))();
  }

  const listeners = new Set<(e: DbEvent) => void>();
  const emit = (e: DbEvent) => listeners.forEach((l) => l(e));

  /** The real date and time; the demo's fixed day only while demo data is loaded. */
  const now = () => (db.meta.demoClock ? mockNow() : localIsoDateTime());

  function write<R>(fn: (tx: Tx) => R, change?: ChangeMeta): { result: R; change?: AgentChange } {
    const beforeSettings = JSON.stringify(db.settings);
    const beforeMeta = JSON.stringify(db.meta);
    const tx = new Tx(db);
    let result: R;
    try {
      result = fn(tx);
    } catch (err) {
      applyPatches(db, tx.patches);
      db.settings = JSON.parse(beforeSettings) as Settings;
      db.meta = JSON.parse(beforeMeta) as Db['meta'];
      throw err;
    }

    let record: AgentChange | undefined;
    if (change) {
      const after = (p: Patch) => structuredClone((db[p.table] as unknown as Record<ID, unknown>)[p.id] ?? null);
      record = {
        ...change,
        id: newId('ch'),
        at: now(),
        undo: tx.patches.map((p) => ({ ...p, after: after(p) })),
        undone: false,
      };
      db.changes[record.id] = record;
    }

    const afterSettings = JSON.stringify(db.settings);
    const afterMeta = JSON.stringify(db.meta);

    try {
      sqlite.transaction(() => {
        for (const p of tx.patches) {
          if (p.table === 'settings') continue; // saved whole, just below
          const row = (db[p.table] as Record<ID, Tables[typeof p.table]>)[p.id];
          if (row === undefined) deleteRow(orm, p.table, p.id);
          else upsertRow(orm, p.table, p.id, row);
        }
        if (afterSettings !== beforeSettings) upsertState(orm, 'settings', db.settings);
        if (afterMeta !== beforeMeta) upsertState(orm, 'meta', db.meta);
        if (record) upsertChange(orm, record);
      })();
    } catch (err) {
      applyPatches(db, tx.patches);
      db.settings = JSON.parse(beforeSettings) as Settings;
      db.meta = JSON.parse(beforeMeta) as Db['meta'];
      if (record) Reflect.deleteProperty(db.changes, record.id);
      throw err;
    }

    emit({ type: 'changed' });
    return { result, change: record };
  }

  function undo(id: ID) {
    const all = Object.values(db.changes);
    const index = all.findIndex((c) => c.id === id);
    const change = all[index];
    if (!change) throw new Error("Couldn't find that change.");
    if (change.undone) return;

    const keys = new Set(change.undo.map((p) => `${p.table}:${p.id}`));
    const later = all.slice(index + 1).find((c) => !c.undone && c.undo.some((p) => keys.has(`${p.table}:${p.id}`)));
    if (later) throw new Error(`A later change touched the same thing. Undo that one first: ${later.summary}.`);
    if (change.undo.some((p) => p.before !== null && !(p.id in db[p.table]))) {
      throw new Error("Something this changed has since been removed, so it can't be undone.");
    }
    const madeIdeas = new Set(change.undo.filter((p) => p.table === 'ideas' && p.before === null).map((p) => p.id));
    if (Object.values(db.pieces).some((p) => madeIdeas.has(p.ideaId))) {
      throw new Error("Something was made from this idea since, so it can't be undone.");
    }
    const current = (p: Patch) => JSON.stringify((db[p.table] as unknown as Record<ID, unknown>)[p.id] ?? null);
    if (change.undo.some((p) => p.after !== undefined && current(p) !== JSON.stringify(p.after))) {
      throw new Error("You've changed this since, so Undo would lose your edits. Change or remove it by hand instead.");
    }

    const updatedChange: AgentChange = { ...change, undone: true };
    const beforeRollback = change.undo.map((p) => ({
      table: p.table,
      id: p.id,
      current: structuredClone((db[p.table] as unknown as Record<ID, unknown>)[p.id] ?? null),
    }));

    applyPatches(db, change.undo);
    db.changes[id] = updatedChange;

    try {
      sqlite.transaction(() => {
        if (change.undo.some((p) => p.table === 'settings')) upsertState(orm, 'settings', db.settings);
        for (const p of [...change.undo].reverse()) {
          if (p.table === 'settings') continue;
          const row = (db[p.table] as unknown as Record<ID, unknown>)[p.id];
          if (row === undefined) deleteRow(orm, p.table, p.id);
          else upsertRow(orm, p.table, p.id, row);
        }
        upsertChange(orm, updatedChange);
      })();
    } catch (err) {
      for (const b of beforeRollback) {
        const tbl = db[b.table] as unknown as Record<ID, unknown>;
        if (b.current === null) Reflect.deleteProperty(tbl, b.id);
        else tbl[b.id] = b.current;
      }
      db.changes[id] = change;
      throw err;
    }

    emit({ type: 'changed' });
  }

  function reset(mode: 'seed' | 'empty') {
    const next = mode === 'seed' ? seedDb() : emptyDb();
    sqlite.transaction(() => {
      writeFullDb(orm, next);
      orm.delete(schema.agentSessions).run();
    })();
    db = next;
    emit({ type: 'changed' });
  }

  function getAgentSession(thread: string, provider: string): string | undefined {
    const row = orm
      .select({ sessionId: schema.agentSessions.sessionId, provider: schema.agentSessions.provider })
      .from(schema.agentSessions)
      .where(eq(schema.agentSessions.thread, thread))
      .get();
    return row && row.provider === provider ? row.sessionId : undefined;
  }

  function setAgentSession(thread: string, provider: string, sessionId: string) {
    const updatedAt = new Date().toISOString();
    orm
      .insert(schema.agentSessions)
      .values({ thread, provider, sessionId, updatedAt })
      .onConflictDoUpdate({
        target: schema.agentSessions.thread,
        set: { provider, sessionId, updatedAt },
      })
      .run();
  }

  function clearAgentSession(thread: string) {
    orm.delete(schema.agentSessions).where(eq(schema.agentSessions.thread, thread)).run();
  }

  function clearAgentSessions() {
    orm.delete(schema.agentSessions).run();
  }

  function reload() {
    const fresh = loadFullDb(orm);
    if (!fresh) return;
    db = fresh;
    emit({ type: 'changed' });
  }

  return {
    orm,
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
    getAgentSession,
    setAgentSession,
    clearAgentSession,
    clearAgentSessions,
    close() {
      sqlite.close();
    },
  };
}
