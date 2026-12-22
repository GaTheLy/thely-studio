import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgentProviderId } from '../../../src/domain/types';
import { createSqliteStore } from '../db/sqliteStore';
import { runNamedTool } from '../httpTools';
import { createCdeService } from '../service';
import { claudePrompt } from './claudeProvider';
import { buildCodexArgs } from './codexProvider';
import { createDirectApiProvider } from './directApiProvider';
import { loadTurnImage } from './image';
import { createApiKeyStore } from './keyStore';
import type { AgentTurnRequest } from './provider';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function workspace() {
  const dir = mkdtempSync(join(tmpdir(), 'cde-shot-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'screenshots'));
  writeFileSync(join(dir, 'screenshots', '1-shot.png'), PNG);
  writeFileSync(join(dir, 'secret.png'), PNG);
  writeFileSync(join(dir, 'screenshots', 'notes.png'), 'not an image');
  return dir;
}

describe('Reading a 48-hour screenshot', () => {
  it('loads only real images from the staged screenshots folder', () => {
    const ws = workspace();
    expect(loadTurnImage(ws, 'screenshots/1-shot.png')).toMatchObject({ mediaType: 'image/png', base64: PNG.toString('base64') });
    expect(() => loadTurnImage(ws, '../secret.png')).toThrow('screenshot');
    expect(() => loadTurnImage(ws, 'screenshots/notes.png')).toThrow('PNG, JPG or WebP');
  });

  it('gives Claude Code the picture itself, since its Read tool is off', async () => {
    const prompt = claudePrompt('Read it', loadTurnImage(workspace(), 'screenshots/1-shot.png'));
    if (typeof prompt === 'string') throw new Error('expected a message with an image');
    const messages = [];
    for await (const m of prompt) messages.push(m);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.message.content).toEqual([
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: PNG.toString('base64') } },
      { type: 'text', text: 'Read it' },
    ]);
    expect(claudePrompt('Hi')).toBe('Hi');
  });

  it.each<[AgentProviderId, unknown]>([
    ['claude', { content: [{ type: 'text', text: 'ok' }] }],
    ['codex', { output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok' }] }] }],
    ['antigravity', { candidates: [{ content: { parts: [{ text: 'ok' }] } }] }],
  ])('sends the picture on an API key (%s)', async (provider, reply) => {
    const workspaceDir = workspace();
    const store = createSqliteStore(':memory:', 'seed');
    const keyStore = createApiKeyStore({
      filePath: join(workspaceDir, 'keys.json'),
      cipher: { isAvailable: () => true, encrypt: (s) => s, decrypt: (s) => s },
      env: {},
    });
    keyStore.setKey(provider, 'test-key');
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(reply)));
    const p = createDirectApiProvider({ provider, store, keyStore, fetchImpl, workspaceDir });
    await p.runTurn({ thread: 'piece:x', prompt: 'Read it', mode: 'api-key', image: 'screenshots/1-shot.png' });
    const body = String(fetchImpl.mock.calls[0]?.[1]?.body);
    expect(body).toContain(PNG.toString('base64'));
    expect(body).toContain('image/png');
    expect(body).toContain('Read it');
    store.close();
  });

  it('lets Codex use our own tools without an approval nobody can give', () => {
    const args = buildCodexArgs({ thread: 'board', prompt: 'x', apiInfoPath: '/a', mcpScriptPath: '/m' });
    expect(args).toContain('mcp_servers.cde.default_tools_approval_mode="approve"');
  });

  it('never makes numbers up, and keeps the ones the creator typed', () => {
    const store = createSqliteStore(':memory:', 'seed');
    const posted = Object.values(store.read().outputs).find((o) => o.status === 'posted' && !store.read().results[o.id]);
    if (!posted) throw new Error('seed has no posted output without numbers');
    expect(() => runNamedTool(store, 'enter_results', { pieceId: posted.pieceId })).toThrow('outputId');
    expect(store.read().results[posted.id]).toBeUndefined();

    store.write((tx) => tx.put('results', posted.id, { outputId: posted.id, enteredAt: '2026-12-12T09:00', follows: 12 }));
    runNamedTool(store, 'enter_results', { outputId: posted.id, views: 900 });
    expect(store.read().results[posted.id]).toMatchObject({ views: 900, follows: 12 });
    store.close();
  });

  it('passes the picture to the agent, and again on Retry', async () => {
    const seen: AgentTurnRequest[] = [];
    const service = createCdeService({
      initial: 'seed',
      prepareScreenshot: async () => 'screenshots/1-shot.png',
      agentProvider: {
        id: 'claude',
        checkStatus: async (mode) => ({ provider: 'claude', installed: true, signedIn: true, mode, detail: '' }),
        runTurn: async (req) => {
          seen.push(req);
          if (seen.length === 1) throw new Error('Busy');
          return { text: 'Saved.', changeIds: [] };
        },
        stop: () => undefined,
      },
    });
    const posted = Object.values(service.store.read().outputs).find((o) => o.status === 'posted');
    if (!posted) throw new Error('seed has no posted output');
    const thread = `piece:${posted.pieceId}`;
    await service.api.readScreenshot(posted.pieceId);
    const failed = () => Object.values(service.store.read().messages).find((m) => m.thread === thread && m.failedPrompt);
    await vi.waitFor(() => expect(failed()).toBeDefined());
    const msg = failed();
    await service.api.sendMessage(thread, msg?.failedPrompt ?? '', { retryMessageId: msg?.id });
    await vi.waitFor(() => expect(seen).toHaveLength(2));
    expect(seen.map((r) => r.image)).toEqual(['screenshots/1-shot.png', 'screenshots/1-shot.png']);
    await vi.waitFor(() => expect(Object.values(service.store.read().messages).some((m) => m.text === 'Saved.')).toBe(true));
    service.close();
  });
});
