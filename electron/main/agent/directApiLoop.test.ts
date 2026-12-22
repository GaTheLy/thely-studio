import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentEffort, AgentProviderId } from '../../../src/domain/types';
import { createSqliteStore, type SqliteStore } from '../db/sqliteStore';
import { createDirectApiProvider } from './directApiProvider';
import { createApiKeyStore } from './keyStore';

type Json = Record<string, unknown>;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('API key mode: what we send, and how a turn ends', () => {
  let dir: string;
  let store: SqliteStore;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cde-loop-'));
    store = createSqliteStore(':memory:', 'seed');
  });
  afterEach(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });

  /** Runs one turn; `reply` answers each request in order (the last one repeats). */
  async function turn(provider: AgentProviderId, replies: (Json | ((init?: RequestInit) => Promise<Response>))[], opts: { model?: string; effort?: AgentEffort; stepTimeoutMs?: number } = {}) {
    const keyStore = createApiKeyStore({ filePath: join(dir, 'keys.json'), cipher: { isAvailable: () => true, encrypt: (s) => s, decrypt: (s) => s }, env: {} });
    keyStore.setKey(provider, 'test-key');
    const sent: { url: string; body: Json }[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (url, init) => {
      const reply = replies[Math.min(sent.length, replies.length - 1)];
      sent.push({ url: String(url), body: JSON.parse(String(init?.body)) as Json });
      return typeof reply === 'function' ? reply(init) : json(reply);
    });
    const p = createDirectApiProvider({ provider, store, keyStore, fetchImpl, stepTimeoutMs: opts.stepTimeoutMs });
    const result = await p.runTurn({ thread: 'ideas', prompt: 'Hi', mode: 'api-key', model: opts.model, effort: opts.effort }).catch((e: Error) => e);
    return { result, sent };
  }
  const ok = (r: Awaited<ReturnType<typeof turn>>['result']) => {
    if (r instanceof Error) throw r;
    return r;
  };

  const claudeText = { content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' };
  const claudeSave = (title: string) => ({ content: [{ type: 'tool_use', id: `t-${title}`, name: 'suggest_ideas', input: { title } }], stop_reason: 'tool_use' });

  it.each<AgentEffort>(['low', 'medium', 'high'])('Claude: %s effort is sent the way current models accept', async (effort) => {
    const { sent } = await turn('claude', [claudeText], { effort });
    expect(sent[0]?.body).toMatchObject({ output_config: { effort }, max_tokens: 16_000 });
    expect(sent[0]?.body).not.toHaveProperty('thinking');
  });

  it('Claude: older models that have no effort setting are not sent one', async () => {
    const { sent } = await turn('claude', [claudeText], { effort: 'high', model: 'claude-haiku-4-5' });
    expect(sent[0]?.body).not.toHaveProperty('output_config');
  });

  it('OpenAI: uses the Responses API, where tools work, and sends its reasoning back', async () => {
    const reasoning = { type: 'reasoning', id: 'rs_1', encrypted_content: 'abc' };
    const call = { type: 'function_call', id: 'fc_1', call_id: 'call_1', name: 'get_analytics', arguments: '{}' };
    const { result, sent } = await turn(
      'codex',
      [
        { status: 'completed', output: [reasoning, call], usage: { input_tokens: 300, output_tokens: 20, input_tokens_details: { cached_tokens: 100 } } },
        { status: 'completed', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Checked.' }] }], usage: { input_tokens: 380, output_tokens: 12 } },
      ],
      { effort: 'high' },
    );
    expect(sent[0]?.url).toBe('https://api.openai.com/v1/responses');
    expect(sent[0]?.body).toMatchObject({ store: false, reasoning: { effort: 'high' } });
    expect((sent[0]?.body.tools as Json[])[0]).toMatchObject({ type: 'function', strict: false });
    const input = sent[1]?.body.input as Json[];
    expect(input.slice(-3)).toMatchObject([reasoning, call, { type: 'function_call_output', call_id: 'call_1' }]);
    expect(ok(result)).toMatchObject({ text: 'Checked.', usage: { inputTokens: 680, cachedInputTokens: 100, outputTokens: 32 } });
  });

  it('OpenAI: a model without reasoning gets no reasoning setting', async () => {
    const { sent } = await turn('codex', [{ output: [] }], { effort: 'high', model: 'gpt-4.1' });
    expect(sent[0]?.body).not.toHaveProperty('reasoning');
  });

  it('Gemini: sends the effort as a thinking level, on a model that still exists', async () => {
    const { sent } = await turn('antigravity', [{ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }], { effort: 'low' });
    expect(sent[0]?.url).toContain('gemini-3.8-flash');
    expect(sent[0]?.body.generationConfig).toEqual({ thinkingConfig: { thinkingLevel: 'low' } });
  });

  it.each<[AgentProviderId, Json]>([
    ['claude', { ...claudeSave('Half'), stop_reason: 'max_tokens' }],
    ['codex', { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [{ type: 'function_call', call_id: 'c', name: 'suggest_ideas', arguments: '{"title":"Half"}' }] }],
    ['antigravity', { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ functionCall: { name: 'suggest_ideas', args: { title: 'Half' } } }] } }] }],
  ])('never runs a tool from a reply that was cut off (%s)', async (provider, reply) => {
    const { result, sent } = await turn(provider, [reply]);
    expect(sent).toHaveLength(1);
    expect(Object.values(store.read().ideas).some((i) => i.title === 'Half')).toBe(false);
    expect(ok(result).text).toContain('cut off');
  });

  it.each<[AgentProviderId, Json]>([
    ['claude', { content: [], stop_reason: 'refusal' }],
    ['codex', { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: "I can't help with that." }] }] }],
    ['antigravity', { candidates: [{ finishReason: 'SAFETY' }] }],
    ['antigravity', { promptFeedback: { blockReason: 'SAFETY' } }],
  ])('says so when the AI declines (%s)', async (provider, reply) => {
    expect(ok((await turn(provider, [reply])).result).text).toContain('declined');
  });

  it('after the last tool step, asks once more without tools, so the reply says what was done', async () => {
    const analytics = { content: [{ type: 'tool_use', id: 't', name: 'get_analytics', input: {} }], stop_reason: 'tool_use' };
    const { result, sent } = await turn('claude', [...Array.from({ length: 8 }, () => analytics), { content: [{ type: 'text', text: 'I checked. The rest is left.' }], stop_reason: 'end_turn' }]);
    expect(sent).toHaveLength(9);
    expect(sent[7]?.body).not.toHaveProperty('tool_choice');
    expect(sent[8]?.body.tool_choice).toEqual({ type: 'none' });
    expect(ok(result).text).toBe('I checked. The rest is left.');
  });

  const hang = (init?: RequestInit) =>
    new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error)));

  it('says it timed out, not that the creator stopped it', async () => {
    const { result } = await turn('claude', [hang], { stepTimeoutMs: 20 });
    expect(result).toBeInstanceOf(Error);
    expect((result as Error).message).toContain('took too long');
  });

  it.each([
    ['a timeout', hang, 'took too long'],
    ['a busy server', async () => json({ error: { message: 'Overloaded' } }, 529), 'Overloaded'],
  ])('keeps the receipts when %s comes after something was saved', async (_, failure, words) => {
    const { result } = await turn('claude', [claudeSave('Kept'), failure], { stepTimeoutMs: 20 });
    expect(ok(result).changeIds).toHaveLength(1);
    expect(ok(result).text).toContain(words);
  });

  it('does not offer to run a turn again after it posted a card', async () => {
    const pitch = { content: [{ type: 'tool_use', id: 't', name: 'suggest_ideas', input: { pitches: [{ title: 'A', angle: 'b' }] } }], stop_reason: 'tool_use' };
    const { result } = await turn('claude', [pitch, async () => json({ error: { message: 'Overloaded' } }, 529)]);
    expect(ok(result).text).toContain('Overloaded');
  });

  it('sends the chat in the order it happened, without messages still waiting', async () => {
    const at = '2026-12-12T10:00';
    store.write((tx) => {
      tx.put('messages', 'z', { id: 'z', thread: 'ideas', role: 'user', text: 'Question', changeIds: [], at });
      tx.put('messages', 'a', { id: 'a', thread: 'ideas', role: 'agent', text: 'Answer', changeIds: [], at });
      tx.put('messages', 'w', { id: 'w', thread: 'ideas', role: 'user', text: 'Later', changeIds: [], at, waiting: true });
    });
    const { sent } = await turn('claude', [claudeText]);
    const texts = (sent[0]?.body.messages as { content: string | { text: string }[] }[]).map((m) => (typeof m.content === 'string' ? m.content : m.content[0]?.text));
    expect(texts.slice(-3)).toEqual(['Question', 'Answer', 'Hi']);
  });

  it('Gemini: a saved choice of a retired model uses the default instead', async () => {
    const { sent } = await turn('antigravity', [{ candidates: [] }], { model: 'gemini-2.0-flash' });
    expect(sent[0]?.url).toContain('gemini-3.8-flash');
  });
});
