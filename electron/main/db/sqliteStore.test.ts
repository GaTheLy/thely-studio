import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createMockApi } from '../../../src/api/mock';
import { createSqliteStore, type SqliteStore } from './sqliteStore';

const tempDirs: string[] = [];
const stores: SqliteStore[] = [];

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'cde-sqlite-'));
  tempDirs.push(dir);
  return join(dir, 'cde.sqlite');
}

function track(s: SqliteStore) {
  stores.push(s);
  return s;
}

afterEach(() => {
  while (stores.length > 0) {
    stores.pop()?.close();
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('P2.3 SQLite store and Drizzle migrations', () => {
  it('rolls back both memory and SQLite when a write throws', () => {
    const dbPath = tempDb();
    const store = createSqliteStore(dbPath, 'seed');
    const firstPiece = Object.values(store.read().pieces)[0];
    expect(firstPiece).toBeDefined();
    if (!firstPiece) return;
    const origTitle = firstPiece.title;

    expect(() =>
      store.write((tx) => {
        tx.update('pieces', firstPiece.id, { title: 'Should roll back' });
        tx.db.settings = { ...tx.db.settings, weeklyHours: 99 };
        throw new Error('boom');
      }),
    ).toThrow('boom');

    expect(store.read().pieces[firstPiece.id]?.title).toBe(origTitle);
    expect(store.read().settings.weeklyHours).not.toBe(99);
    store.close();

    // Reopen from disk and confirm nothing leaked into SQLite
    const reopened = track(createSqliteStore(dbPath, 'empty'));
    expect(reopened.read().pieces[firstPiece.id]?.title).toBe(origTitle);
    expect(reopened.read().settings.weeklyHours).not.toBe(99);
  });

  it('persists pieces, outputs, receipts, and settings across close and reopen', async () => {
    const dbPath = tempDb();
    const s1 = createSqliteStore(dbPath, 'seed');
    const api1 = createMockApi({ store: s1, latency: [0, 0], agentDelay: [0, 0] });

    const ideaId = await api1.createIdea({ title: 'SQLite persistence test' });
    await api1.updateSettings({ weeklyHours: 14 });
    const pieceIds = await api1.makeIt({
      ideaId,
      pieces: [{ format: 'short', platforms: ['shorts'], publishDate: '2026-12-20' }],
    });
    expect(pieceIds).toHaveLength(1);
    s1.close();

    const s2 = track(createSqliteStore(dbPath, 'empty'));
    const snap = s2.snapshot();
    expect(snap.ideas[ideaId]?.title).toBe('SQLite persistence test');
    expect(snap.settings.weeklyHours).toBe(14);
    expect(snap.pieces[pieceIds[0] ?? '']).toBeDefined();
  });

  it('undoes an untouched receipt after the app restarts', async () => {
    const dbPath = tempDb();
    createSqliteStore(dbPath, 'seed').close();
    const s = createSqliteStore(dbPath, 'empty');
    const api = createMockApi({ store: s, latency: [0, 0], agentDelay: [0, 0] });
    await api.undoChange('ch-mr-reschedule');
    expect(s.read().outputs['out-mr-youtube']?.scheduledAt).toBe('2026-12-17T19:00');
    s.close();
  });

  it('records agent receipts with Undo and refuses Undo if the user edited the row since', async () => {
    const dbPath = tempDb();
    const s1 = createSqliteStore(dbPath, 'seed');

    // Pick a scheduled output and let the agent change it via store.write with change metadata
    const out = Object.values(s1.read().outputs).find((o) => o.scheduledAt);
    expect(out).toBeDefined();
    if (!out) return;

    const { change } = s1.write(
      (tx) => {
        tx.update('outputs', out.id, { caption: 'Agent draft caption' });
      },
      { tool: 'save_draft', summary: 'Drafted caption', detail: 'Drafted caption', target: { kind: 'output', id: out.id } },
    );
    expect(change).toBeDefined();
    if (!change) return;

    // Close & reopen: receipt and after-state survive
    s1.close();
    const s2 = createSqliteStore(dbPath, 'empty');
    const api2 = createMockApi({ store: s2, latency: [0, 0], agentDelay: [0, 0] });
    expect(s2.read().outputs[out.id]?.caption).toBe('Agent draft caption');

    // User edits the caption by hand -> Undo MUST refuse so user edits are never lost
    await api2.updateOutput(out.id, { caption: 'My own hand-edited caption' });
    await expect(api2.undoChange(change.id)).rejects.toThrow("You've changed this since");
    expect(s2.read().outputs[out.id]?.caption).toBe('My own hand-edited caption');

    // Clean agent change without subsequent user edits CAN be undone, and persists across reopen
    const { change: ch2 } = s2.write(
      (tx) => {
        tx.update('outputs', out.id, { caption: 'Second agent tweak' });
      },
      { tool: 'save_draft', summary: 'Tweaked caption', detail: 'Tweaked caption', target: { kind: 'output', id: out.id } },
    );
    expect(ch2).toBeDefined();
    if (!ch2) return;
    await api2.undoChange(ch2.id);
    expect(s2.read().outputs[out.id]?.caption).toBe('My own hand-edited caption');
    expect(s2.read().changes[ch2.id]?.undone).toBe(true);
    s2.close();

    const s3 = track(createSqliteStore(dbPath, 'empty'));
    expect(s3.read().outputs[out.id]?.caption).toBe('My own hand-edited caption');
    expect(s3.read().changes[ch2.id]?.undone).toBe(true);
  });

  it('supports reset(seed) and reset(empty) transactionally on SQLite', () => {
    const dbPath = tempDb();
    const s1 = createSqliteStore(dbPath, 'empty');
    expect(Object.keys(s1.read().pieces)).toHaveLength(0);

    s1.reset('seed');
    expect(Object.keys(s1.read().pieces).length).toBeGreaterThan(0);
    s1.close();

    const s2 = createSqliteStore(dbPath, 'empty');
    expect(Object.keys(s2.read().pieces).length).toBeGreaterThan(0);

    s2.reset('empty');
    expect(Object.keys(s2.read().pieces)).toHaveLength(0);
    s2.close();

    const s3 = track(createSqliteStore(dbPath, 'seed'));
    expect(Object.keys(s3.read().pieces)).toHaveLength(0);
    expect(s3.read().settings.firstRunDone).toBe(false);
  });

  it('runs the scripted agent reschedule and Undo end-to-end on in-memory SQLite', async () => {
    const store = track(createSqliteStore(':memory:', 'seed'));
    const api = createMockApi({ store, latency: [0, 0], agentDelay: [0, 0] });

    const beforeSnap = await api.getSnapshot();
    const beforeChanges = Object.keys(beforeSnap.changes).length;

    await api.sendMessage('board', 'Move the backprop explanation video to Tuesday 7pm');
    // Wait briefly for scripted agent async reply
    for (let i = 0; i < 20; i++) {
      if (Object.keys(store.read().changes).length > beforeChanges) break;
      await new Promise((r) => setTimeout(r, 15));
    }

    const afterSnap = await api.getSnapshot();
    const newChange = Object.values(afterSnap.changes).find((c) => !(c.id in beforeSnap.changes));
    expect(newChange).toBeDefined();
    if (!newChange) return;

    await api.undoChange(newChange.id);
    expect(store.read().changes[newChange.id]?.undone).toBe(true);
  });
});
