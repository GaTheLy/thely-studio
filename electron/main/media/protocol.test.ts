import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createSqliteStore, type SqliteStore } from '../db/sqliteStore';
import { createMediaProtocolHandler, resolveAllowedMediaPath } from './protocol';

const stores: SqliteStore[] = [];
const dirs: string[] = [];

afterEach(() => {
  while (stores.length > 0) stores.pop()?.close();
  while (dirs.length > 0) {
    const d = dirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('P4b.2 cde-media:// secure protocol handler', () => {
  it('allows linked footage & exports, serves Range requests, and rejects unlinked paths with 403', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cde-media-test-'));
    dirs.push(dir);
    const clipPath = join(dir, 'SC01_T1.mp4');
    const exportPath = join(dir, 'master.mp4');
    const secretPath = join(dir, 'secret.mp4');
    writeFileSync(clipPath, '0123456789abcdef');
    writeFileSync(exportPath, 'fedcba9876543210');
    writeFileSync(secretPath, 'not-linked');

    const store = createSqliteStore(':memory:', 'empty');
    stores.push(store);
    store.write((tx) => {
      tx.put('pieces', 'piece-1', {
        id: 'piece-1',
        title: 'Test video',
        format: 'long-video',
        stage: 'editing',
        scriptStyle: 'timed',
        hasShotList: true,
        ideaId: 'idea-1',
        findIds: [],
        createdBy: 'user',
        footageFolder: dir,
        footage: [{ name: 'SC01_T1.mp4', kind: 'video', durationSec: 12, at: '2026-12-15T10:00' }],
        exports: { master: { name: 'master.mp4', path: exportPath, at: '2026-12-15T11:00' } },
      });
    });

    expect(resolveAllowedMediaPath(store, clipPath)).not.toBeNull();
    expect(resolveAllowedMediaPath(store, exportPath)).not.toBeNull();
    expect(resolveAllowedMediaPath(store, secretPath)).toBeNull();
    expect(resolveAllowedMediaPath(store, join(dir, '..', 'etc', 'passwd'))).toBeNull();

    const handler = createMediaProtocolHandler(store);

    // Unlinked file -> 403
    const denied = await handler(new Request(`cde-media://file?path=${encodeURIComponent(secretPath)}`));
    expect(denied.status).toBe(403);

    // Linked file with Range -> 206 Partial Content
    const ranged = await handler(
      new Request(`cde-media://file?path=${encodeURIComponent(clipPath)}`, {
        headers: { range: 'bytes=4-9' },
      }),
    );
    expect(ranged.status).toBe(206);
    expect(ranged.headers.get('content-type')).toBe('video/mp4');
    expect(ranged.headers.get('content-range')).toBe('bytes 4-9/16');
    expect(await ranged.text()).toBe('456789');

    // Linked export full response -> 200
    const full = await handler(new Request(`cde-media://file?path=${encodeURIComponent(exportPath)}`));
    expect(full.status).toBe(200);
    expect(await full.text()).toBe('fedcba9876543210');

    // Suffix Range (bytes=-4 -> last 4 bytes for MP4 moov-at-EOF seeking)
    const suffix = await handler(
      new Request(`cde-media://file?path=${encodeURIComponent(clipPath)}`, { headers: { range: 'bytes=-4' } }),
    );
    expect(suffix.status).toBe(206);
    expect(suffix.headers.get('content-range')).toBe('bytes 12-15/16');
    expect(await suffix.text()).toBe('cdef');

    // Empty Range (bytes=-) -> 416
    const badRange = await handler(
      new Request(`cde-media://file?path=${encodeURIComponent(clipPath)}`, { headers: { range: 'bytes=-' } }),
    );
    expect(badRange.status).toBe(416);

    // HEAD request -> 200 with headers and empty body
    const head = await handler(new Request(`cde-media://file?path=${encodeURIComponent(clipPath)}`, { method: 'HEAD' }));
    expect(head.status).toBe(200);
    expect(head.headers.get('content-length')).toBe('16');
    expect(await head.text()).toBe('');
  });
});
