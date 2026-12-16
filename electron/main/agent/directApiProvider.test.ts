import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSqliteStore } from '../db/sqliteStore';
import { createDirectApiProvider, testDirectApiConnection } from './directApiProvider';
import { createApiKeyStore, type KeyCipher } from './keyStore';

const fakeCipher: KeyCipher = {
  isAvailable: () => true,
  encrypt: (plain) => Buffer.from(plain, 'utf8').toString('base64'),
  decrypt: (blob) => Buffer.from(blob, 'base64').toString('utf8'),
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('DirectApiProvider (P0.1 Zero-Terminal BYO-AI)', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  function makeKeyStore(provider: 'claude' | 'codex' | 'antigravity', key: string) {
    const dir = mkdtempSync(join(tmpdir(), 'cde-direct-'));
    dirs.push(dir);
    const ks = createApiKeyStore({ filePath: join(dir, 'keys.json'), cipher: fakeCipher, env: {} });
    ks.setKey(provider, key);
    return ks;
  }

  it('runs a multi-step Anthropic tool loop against SQLite with receipts and token usage', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    const keyStore = makeKeyStore('claude', 'sk-ant-test-key');

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          content: [
            { type: 'tool_use', id: 'tu_1', name: 'suggest_ideas', input: { title: 'Testing Direct API', suggestedFormat: 'long-video' } },
          ],
          usage: { input_tokens: 420, output_tokens: 85 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          content: [{ type: 'text', text: 'Saved "Testing Direct API" to your Ideas bank.' }],
          usage: { input_tokens: 510, output_tokens: 24 },
        }),
      );

    const provider = createDirectApiProvider({ provider: 'claude', store, keyStore, fetchImpl: fetchMock });
    const result = await provider.runTurn({ thread: 'ideas', prompt: 'Save this idea', mode: 'api-key' });

    expect(result.text).toBe('Saved "Testing Direct API" to your Ideas bank.');
    expect(result.changeIds).toHaveLength(1);
    expect(result.usage).toMatchObject({ inputTokens: 930, outputTokens: 109, provider: 'claude', mode: 'api-key' });
    expect(Object.values(store.read().ideas).some((i) => i.title === 'Testing Direct API')).toBe(true);
    store.close();
  });

  it('runs OpenAI tool loop and Gemini tool loop cleanly', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    const openaiKeys = makeKeyStore('codex', 'sk-openai-test');
    const openaiFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          choices: [{ message: { content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'get_analytics', arguments: '{}' } }] } }],
          usage: { prompt_tokens: 300, completion_tokens: 20 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          choices: [{ message: { content: 'Checked your analytics.' } }],
          usage: { prompt_tokens: 380, completion_tokens: 12 },
        }),
      );

    const openai = createDirectApiProvider({ provider: 'codex', store, keyStore: openaiKeys, fetchImpl: openaiFetch });
    const oaiRes = await openai.runTurn({ thread: 'board', prompt: 'What is working?', mode: 'api-key' });
    expect(oaiRes.text).toBe('Checked your analytics.');
    expect(oaiRes.usage).toMatchObject({ inputTokens: 680, outputTokens: 32, provider: 'codex' });

    const geminiKeys = makeKeyStore('antigravity', 'AIza-test-key');
    const geminiFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        candidates: [{ content: { parts: [{ text: 'Halo! Siap bantu bikin skrip.' }] } }],
        usageMetadata: { promptTokenCount: 250, candidatesTokenCount: 15 },
      }),
    );

    const gemini = createDirectApiProvider({ provider: 'antigravity', store, keyStore: geminiKeys, fetchImpl: geminiFetch });
    const gemRes = await gemini.runTurn({ thread: 'ideas', prompt: 'Halo', mode: 'api-key' });
    expect(gemRes.text).toBe('Halo! Siap bantu bikin skrip.');
    expect(gemRes.usage).toMatchObject({ inputTokens: 250, outputTokens: 15, provider: 'antigravity' });
    store.close();
  });

  it('verifies API keys via testDirectApiConnection', async () => {
    const okFetch = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ data: [] }, 200));
    const ok = await testDirectApiConnection('codex', 'sk-valid', { fetchImpl: okFetch });
    expect(ok.ok).toBe(true);

    const badFetch = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ error: { message: 'Invalid API key' } }, 401));
    const bad = await testDirectApiConnection('claude', 'sk-bad', { fetchImpl: badFetch });
    expect(bad.ok).toBe(false);
    expect(bad.detail).toContain('Invalid API key');
  });

  it('replays multi-turn session history per thread without duplicating the current prompt or leaking across sessions', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    const keyStore = makeKeyStore('claude', 'sk-ant-test-key');

    // Seed an existing session with 2 prior turns + the current prompt already persisted by sendMessage
    store.write((tx) => {
      tx.put('messages', 'hm1', { id: 'hm1', thread: 'ideas:s_1', role: 'user', text: 'Give me 3 angles on desk setups', at: '2026-12-16T10:00', changeIds: [] });
      tx.put('messages', 'hm2', { id: 'hm2', thread: 'ideas:s_1', role: 'agent', text: 'Here are 3 angles: 1) Budget, 2) Cable management, 3) Lighting.', at: '2026-12-16T10:01', changeIds: [] });
      tx.put('messages', 'hm3', { id: 'hm3', thread: 'ideas:s_1', role: 'user', text: 'Make #2 punchier', at: '2026-12-16T10:02', changeIds: [] });
      // Another session that must NOT leak into ideas:s_1
      tx.put('messages', 'other1', { id: 'other1', thread: 'ideas:s_other', role: 'user', text: 'Unrelated secret topic', at: '2026-12-16T09:00', changeIds: [] });
    });

    const capturedBodies: Record<string, unknown>[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      capturedBodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
      return jsonResponse({
        content: [{ type: 'text', text: 'Punchier #2 ready.' }],
        usage: { input_tokens: 300, output_tokens: 20 },
      });
    });

    const provider = createDirectApiProvider({ provider: 'claude', store, keyStore, fetchImpl: fetchMock });
    await provider.runTurn({ thread: 'ideas:s_1', prompt: 'Make #2 punchier', mode: 'api-key' });

    const sentMsgs = capturedBodies[0]?.messages as { role: string; content: unknown }[];
    expect(sentMsgs).toHaveLength(3);
    expect(sentMsgs[0]).toEqual({ role: 'user', content: 'Give me 3 angles on desk setups' });
    expect(sentMsgs[1]?.role).toBe('assistant');
    expect(sentMsgs[2]).toEqual({ role: 'user', content: 'Make #2 punchier' });
    expect(JSON.stringify(sentMsgs)).not.toContain('Unrelated secret topic');

    // A brand-new session starts completely clean
    await provider.runTurn({ thread: 'ideas:s_brand_new', prompt: 'Fresh start', mode: 'api-key' });
    const freshMsgs = capturedBodies[1]?.messages as { role: string; content: unknown }[];
    expect(freshMsgs).toEqual([{ role: 'user', content: 'Fresh start' }]);
    store.close();
  });
});
