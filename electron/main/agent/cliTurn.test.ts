import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSqliteStore, type SqliteStore } from '../db/sqliteStore';
import { runNamedTool } from '../httpTools';
import { createProviderRegistry } from './registry';
import { runCliTurn, type CliRun } from './cliTurn';

const reply = (text: string): CliRun => ({ text, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 });

describe('A turn on a CLI plan', () => {
  let store: SqliteStore;
  beforeEach(() => {
    store = createSqliteStore(':memory:', 'seed');
    store.setAgentSession('ideas', 'codex', 'old');
  });
  afterEach(() => store.close());

  function turn(execute: (resume: string | undefined) => Promise<CliRun>) {
    const resumes: (string | undefined)[] = [];
    const result = runCliTurn({
      store,
      provider: 'codex',
      running: new Map(),
      req: { thread: 'ideas', prompt: 'x', mode: 'plan' },
      translate: (e) => (e as Error).message,
      execute: (resume) => {
        resumes.push(resume);
        return execute(resume);
      },
    });
    return { result, resumes };
  }
  const save = () => runNamedTool(store, 'suggest_ideas', { title: 'Saved once', silent: true });

  it.each([
    'No conversation found with session ID: 0',
    'thread/resume failed: no rollout found for thread id 0 (code -32600)',
    'conversation "0" not found',
    'WARN startup timeout for server x\nError: thread/resume failed: no rollout found for thread id 0',
    'prompt is too long',
  ])('starts fresh when the saved session is gone: %s', async (message) => {
    const { result, resumes } = turn(async (resume) => {
      if (resume) throw new Error(message);
      return reply('Hi');
    });
    expect((await result).text).toBe('Hi');
    expect(resumes).toEqual(['old', undefined]);
  });

  // Wording taken from the installed CLIs.
  it.each([
    '429 rate limit reached', 'Overloaded', '401 unauthorized', 'fetch failed: ETIMEDOUT',
    "You've hit your session limit", "You've hit your limit", 'monthly spend limit',
    'Unable to connect to API. Check your internet connection', 'Connection error.',
    'stream disconnected before completion', 'Selected model is at capacity', 'We are currently experiencing high demand',
    'Connection failed', 'Workspace spend cap reached',
  ])(
    'keeps the conversation when the problem will pass: %s',
    async (message) => {
      const { result, resumes } = turn(async () => { throw new Error(message); });
      await expect(result).rejects.toThrow(message);
      expect(resumes).toEqual(['old']);
      expect(store.getAgentSession('ideas', 'codex')).toBe('old');
    },
  );

  it('never runs again after something was saved', async () => {
    const { result, resumes } = turn(async () => {
      save();
      throw new Error('Something broke');
    });
    const r = await result;
    expect(resumes).toHaveLength(1);
    expect(r.changeIds).toHaveLength(1);
    expect(r.text).toContain('Something broke');
    expect(Object.values(store.read().ideas).filter((i) => i.title === 'Saved once')).toHaveLength(1);
  });

  it('ends at once when stopped, and keeps the receipt, even if the CLI is slow to end', async () => {
    const running = new Map<string, AbortController>();
    const result = runCliTurn({
      store, provider: 'codex', running, req: { thread: 'ideas', prompt: 'x', mode: 'plan' }, translate: String,
      execute: () => {
        save();
        return new Promise<CliRun>(() => undefined);
      },
    });
    running.get('ideas')?.abort();
    const r = await result;
    expect(r.text).toBe('Stopped.');
    expect(r.changeIds).toHaveLength(1);
  });

  it('stops every running turn when the app quits', async () => {
    const running = new Map<string, AbortController>();
    const provider = {
      id: 'codex',
      checkStatus: async () => ({ provider: 'codex' as const, installed: true, signedIn: true, mode: 'plan' as const, detail: '' }),
      stop: (t: string) => running.get(t)?.abort(),
      runTurn: (req: Parameters<typeof runCliTurn>[0]['req']) =>
        runCliTurn({
          store, provider: 'codex', running, req, translate: String,
          execute: (_, { signal }) => new Promise<CliRun>((_r, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
        }),
    };
    const registry = createProviderRegistry({ codex: provider }, 'codex');
    const turns = ['ideas', 'board'].map((thread) => registry.runTurn('codex', { thread, prompt: 'x', mode: 'plan' }));
    expect(registry.running()).toBe(2);
    await registry.stopAll();
    expect(registry.running()).toBe(0);
    expect((await Promise.all(turns)).map((t) => t.changeIds)).toEqual([[], []]);
  });
});
