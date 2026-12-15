import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { CdeBridge } from '../../src/api/bridge';
import { createIpcApi } from '../../src/api/ipc';
import type { DbEvent } from '../../src/api/types';
import { createCdeService, type CdeService } from './service';

/** Simulates Electron's preload bridge connected directly to a main-process CdeService. */
function makeBridge(service: CdeService): CdeBridge {
  return {
    platform: 'darwin',
    today: () => service.api.today(),
    async call(method, args) {
      const res = await service.dispatch(method, args);
      if (!res.ok) throw new Error(res.error);
      return res.value as never;
    },
    on(listener) {
      return service.api.subscribe(listener);
    },
    pathForFile: (file) => file.name,
  };
}

const tempDirs: string[] = [];
const services: CdeService[] = [];

function tempDb() {
  const dir = mkdtempSync(join(tmpdir(), 'cde-ipc-'));
  tempDirs.push(dir);
  return join(dir, 'cde.sqlite');
}

function track(s: CdeService) {
  services.push(s);
  return s;
}

afterEach(() => {
  while (services.length > 0) {
    services.pop()?.close();
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('IPC bridge and main-process service', () => {
  it('starts empty by default and loads demo data on resetDemo', async () => {
    const service = track(createCdeService({ dbPath: ':memory:', agentDelay: [0, 0] }));
    const client = createIpcApi(makeBridge(service));

    const initial = await client.getSnapshot();
    expect(initial.settings.firstRunDone).toBe(false);
    expect(Object.keys(initial.pieces)).toHaveLength(0);

    await client.resetDemo('seed');
    const seeded = await client.getSnapshot();
    expect(seeded.settings.firstRunDone).toBe(true);
    expect(Object.keys(seeded.pieces).length).toBeGreaterThan(0);
  });

  it('rejects unknown or prototype methods on dispatch', async () => {
    const service = track(createCdeService({ dbPath: ':memory:', agentDelay: [0, 0] }));

    const r1 = await service.dispatch('notARealMethod', []);
    expect(r1).toEqual({ ok: false, error: 'Unknown method: notARealMethod' });

    const r2 = await service.dispatch('constructor', []);
    expect(r2).toEqual({ ok: false, error: 'Unknown method: constructor' });
  });

  it('preserves clean creator-facing error messages across the bridge', async () => {
    const service = track(createCdeService({ dbPath: ':memory:', initial: 'seed', agentDelay: [0, 0] }));
    const client = createIpcApi(makeBridge(service));

    await expect(client.undoChange('ch-does-not-exist')).rejects.toThrow("Couldn't find that change.");
  });

  it('syncs edits and broadcasts DbEvents between Mac and phone windows', async () => {
    const service = track(createCdeService({ dbPath: ':memory:', initial: 'seed', agentDelay: [0, 0] }));
    const mac = createIpcApi(makeBridge(service));
    const phone = createIpcApi(makeBridge(service));

    const macEvents: DbEvent[] = [];
    const phoneEvents: DbEvent[] = [];
    const unsubMac = mac.subscribe((e) => macEvents.push(e));
    const unsubPhone = phone.subscribe((e) => phoneEvents.push(e));

    const before = await mac.getSnapshot();
    const firstOutput = Object.values(before.outputs)[0];
    expect(firstOutput).toBeDefined();
    if (!firstOutput) return;

    await phone.updateOutput(firstOutput.id, { caption: 'Edited from the phone window' });

    expect(macEvents.some((e) => e.type === 'changed')).toBe(true);
    expect(phoneEvents.some((e) => e.type === 'changed')).toBe(true);

    const after = await mac.getSnapshot();
    expect(after.outputs[firstOutput.id]?.caption).toBe('Edited from the phone window');

    unsubMac();
    unsubPhone();
  });

  it('persists writes to SQLite across service restarts', async () => {
    const file = tempDb();
    const s1 = createCdeService({ dbPath: file, initial: 'seed', agentDelay: [0, 0] });
    const c1 = createIpcApi(makeBridge(s1));
    const ideaId = await c1.createIdea({ title: 'Saved in SQLite' });
    s1.close();

    const s2 = track(createCdeService({ dbPath: file, initial: 'empty', agentDelay: [0, 0] }));
    const c2 = createIpcApi(makeBridge(s2));
    const snap = await c2.getSnapshot();
    expect(snap.ideas[ideaId]?.title).toBe('Saved in SQLite');
  });
});
