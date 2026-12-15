import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createMockApi } from '../../src/api/mock';
import { brollCsv, brollRows } from '../../src/domain/edit';
import { createSqliteStore, type SqliteStore } from './db/sqliteStore';
import { createFolderWatcher, scanFolder, writeExportFile } from './fsHelpers';

const tempDirs: string[] = [];
const stores: SqliteStore[] = [];
const watchers: { close(): void }[] = [];

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'cde-files-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (watchers.length > 0) watchers.pop()?.close();
  while (stores.length > 0) stores.pop()?.close();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('P2.5 Real files (folder scan, watch, Match by name, disk export)', () => {
  it('scans a real folder, links clips via Match by name, and writes a B-roll export to disk', async () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'SC01_T1.mp4'), 'clip1');
    writeFileSync(join(dir, 'SC02_T1.mov'), 'clip2');
    writeFileSync(join(dir, 'notes.txt'), 'ignored');

    const files = scanFolder(dir);
    expect(files.map((f) => f.name).sort()).toEqual(['SC01_T1.mp4', 'SC02_T1.mov']);
    expect(files.every((f) => f.kind === 'video')).toBe(true);

    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const api = createMockApi({ store, latency: [0, 0], agentDelay: [0, 0] });

    // Create a fresh piece with two shots and point its footageFolder at our real temp folder
    const ideaId = await api.createIdea({ title: 'Real folder test' });
    const [pieceId] = await api.makeIt({
      ideaId,
      pieces: [{ format: 'short', platforms: ['shorts'], publishDate: '2026-12-21' }],
    });
    expect(pieceId).toBeDefined();
    if (!pieceId) return;

    await api.upsertShot({ pieceId, description: 'Opening hook' });
    await api.upsertShot({ pieceId, description: 'Desk b-roll' });
    await api.updatePiece(pieceId, { footageFolder: dir, footage: files });

    // Match by name links SC01_T1.mp4 -> shot 1 and SC02_T1.mov -> shot 2
    const matched = await api.matchFiles(pieceId);
    expect(matched).toBe(2);

    const snap = await api.getSnapshot();
    const piece = snap.pieces[pieceId];
    expect(piece).toBeDefined();
    if (!piece) return;

    const rows = brollRows(snap, pieceId);
    const csv = brollCsv(piece, rows);
    const dest = join(dir, csv.filename);
    const saved = writeExportFile(dest, csv.content);
    expect(saved).toEqual({ saved: true, path: dest });
    const onDisk = readFileSync(dest, 'utf8');
    expect(onDisk).toContain('Opening hook');
    expect(onDisk).toContain('SC01_T1.mp4');
  });

  it('watches a linked folder and picks up new clips written to disk', async () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'SC01_T1.mp4'), 'clip1');

    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const api = createMockApi({ store, latency: [0, 0], agentDelay: [0, 0] });

    const firstPiece = Object.values(store.read().pieces)[0];
    expect(firstPiece).toBeDefined();
    if (!firstPiece) return;

    await api.updatePiece(firstPiece.id, { footageFolder: dir, footage: scanFolder(dir) });
    const watcher = createFolderWatcher(store, { debounceMs: 30 });
    watchers.push(watcher);

    // Give macOS FSEvents a moment to attach before writing the new clip.
    await new Promise((r) => setTimeout(r, 50));
    writeFileSync(join(dir, 'SC03_T2.mp4'), 'clip3');

    for (let i = 0; i < 30; i++) {
      const names = (store.read().pieces[firstPiece.id]?.footage ?? []).map((f) => f.name);
      if (names.includes('SC03_T2.mp4')) break;
      await new Promise((r) => setTimeout(r, 40));
    }

    const finalNames = (store.read().pieces[firstPiece.id]?.footage ?? []).map((f) => f.name);
    expect(finalNames).toContain('SC03_T2.mp4');
  });
});
