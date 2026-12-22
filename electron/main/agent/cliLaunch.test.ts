import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSqliteStore, type SqliteStore } from '../db/sqliteStore';
import { createAntigravityProvider } from './antigravityProvider';
import { createCodexProvider } from './codexProvider';
import { listLiveProviderModels } from './models';

/** Stand-ins for the real CLIs, found on PATH like the real ones. They reply with what they were given. */
describe.skipIf(process.platform === 'win32')('What each CLI is started with', () => {
  let dir: string;
  let store: SqliteStore;
  const fake = (name: string, js: string) => {
    writeFileSync(join(dir, 'bin', name), `#!${process.execPath}\n${js}`);
    chmodSync(join(dir, 'bin', name), 0o755);
  };
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cde-cli-'));
    mkdirSync(join(dir, 'bin'));
    vi.stubEnv('PATH', `${join(dir, 'bin')}${delimiter}${process.env['PATH'] ?? ''}`);
    store = createSqliteStore(':memory:', 'seed');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const opts = () => ({ store, workspaceDir: join(dir, 'ws'), apiInfoPath: '/a', mcpScriptPath: '/m' });

  it('Antigravity: the chat the turn belongs to', async () => {
    fake('agy', `console.log(JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response: process.env.CDE_THREAD } }))`);
    const agy = createAntigravityProvider(opts());
    const replies = await Promise.all(['ideas', 'board'].map((thread) => agy.runTurn({ thread, prompt: 'x', mode: 'plan' })));
    expect(replies.map((r) => r.text)).toEqual(['ideas', 'board']);
  });

  it('Codex: the prompt by stdin, not as an argument', async () => {
    fake('codex', `let p = ''; process.stdin.on('data', (d) => (p += d)).on('end', () => console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: JSON.stringify([p.includes('MY PROMPT'), process.argv.join().includes('MY PROMPT')]) } })))`);
    const reply = await createCodexProvider(opts()).runTurn({ thread: 'ideas', prompt: 'MY PROMPT', mode: 'plan' });
    expect(reply.text).toBe('[true,false]');
  });

  it('Antigravity: an error message never becomes a model to pick', async () => {
    fake('agy', `console.error('not signed in'); process.exit(1)`);
    const models = await listLiveProviderModels('antigravity', 'plan', undefined, { force: true });
    expect(JSON.stringify(models)).not.toContain('not signed in');
    expect(models.length).toBeGreaterThan(1);
  });
});
