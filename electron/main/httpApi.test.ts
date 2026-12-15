import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { DbEvent } from '../../src/api/types';
import { createSqliteStore, type SqliteStore } from './db/sqliteStore';
import { startLocalHttpApi, type LocalApiInfo, type LocalHttpApi } from './httpApi';

const tempDirs: string[] = [];
const stores: SqliteStore[] = [];
const servers: LocalHttpApi[] = [];

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'cde-http-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (servers.length > 0) {
    await servers.pop()?.close();
  }
  while (stores.length > 0) {
    stores.pop()?.close();
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('P2.4 Local HTTP API', () => {
  it('requires a valid bearer token and writes user-only api.json', async () => {
    const dir = tempDir();
    const apiInfoPath = join(dir, 'api.json');
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const api = await startLocalHttpApi(store, { apiInfoPath });
    servers.push(api);

    expect(existsSync(apiInfoPath)).toBe(true);
    const mode = statSync(apiInfoPath).mode & 0o777;
    expect(mode).toBe(0o600);
    const info = JSON.parse(readFileSync(apiInfoPath, 'utf8')) as LocalApiInfo;
    expect(info.port).toBe(api.port);
    expect(info.token).toBe(api.token);

    const noAuth = await fetch(`http://127.0.0.1:${api.port}/health`);
    expect(noAuth.status).toBe(401);

    const badAuth = await fetch(`http://127.0.0.1:${api.port}/health`, {
      headers: { Authorization: 'Bearer wrong-token' },
    });
    expect(badAuth.status).toBe(401);

    const ok = await fetch(`http://127.0.0.1:${api.port}/health`, {
      headers: { Authorization: `Bearer ${api.token}` },
    });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { ok: boolean; tools: string[] };
    expect(body.ok).toBe(true);
    expect(body.tools).toContain('reschedule');

    await api.close();
    servers.pop();
    expect(existsSync(apiInfoPath)).toBe(false);
  });

  it('moves a post via POST /tools/reschedule, records a receipt in the agent panel, and supports Undo', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const api = await startLocalHttpApi(store);
    servers.push(api);

    const events: DbEvent[] = [];
    const unsub = store.subscribe((e) => events.push(e));

    const target = Object.values(store.read().outputs).find((o) => o.scheduledAt && o.status !== 'posted');
    expect(target).toBeDefined();
    if (!target || !target.scheduledAt) return;
    const origTime = target.scheduledAt;

    const res = await fetch(`http://127.0.0.1:${api.port}/tools/reschedule`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${api.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ kind: 'output', id: target.id, to: '2026-12-22T19:00' }),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { ok: boolean; change: { id: string; tool: string } };
    expect(data.ok).toBe(true);
    expect(data.change.tool).toBe('reschedule');

    // Output moved in store
    expect(store.read().outputs[target.id]?.scheduledAt).toBe('2026-12-22T19:00');
    // Receipt message posted to board thread so agent panel shows it with Undo
    const boardMsgs = Object.values(store.read().messages).filter((m) => m.thread === 'board');
    expect(boardMsgs.some((m) => m.changeIds.includes(data.change.id))).toBe(true);
    expect(events.some((e) => e.type === 'changed')).toBe(true);

    // Undo puts the post right back
    store.undo(data.change.id);
    expect(store.read().outputs[target.id]?.scheduledAt).toBe(origTime);
    expect(store.read().changes[data.change.id]?.undone).toBe(true);

    unsub();
  });

  it('returns 404 for unknown tools and 400 for invalid payloads', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const api = await startLocalHttpApi(store);
    servers.push(api);

    const unknown = await fetch(`http://127.0.0.1:${api.port}/tools/nope`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${api.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(unknown.status).toBe(404);

    const bad = await fetch(`http://127.0.0.1:${api.port}/tools/reschedule`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${api.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'output' }),
    });
    expect(bad.status).toBe(400);

    const malformed = await fetch(`http://127.0.0.1:${api.port}/tools/%E0%A4%A`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${api.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(malformed.status).toBe(400);
  });

  it('respects product rule 2 in save_draft: suggests instead of overwriting user-edited fields', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const api = await startLocalHttpApi(store);
    servers.push(api);

    const out = Object.values(store.read().outputs)[0];
    expect(out).toBeDefined();
    if (!out) return;

    store.write((tx) => tx.update('outputs', out.id, { caption: 'My own caption', userEdited: ['caption'] }));

    const res = await fetch(`http://127.0.0.1:${api.port}/tools/save_draft`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${api.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ outputId: out.id, caption: 'Agent rewrite' }),
    });
    expect(res.status).toBe(200);
    const updated = store.read().outputs[out.id];
    expect(updated?.caption).toBe('My own caption');
    expect(updated?.suggestion?.field).toBe('caption');
    expect(updated?.suggestion?.text).toBe('Agent rewrite');
  });
});
