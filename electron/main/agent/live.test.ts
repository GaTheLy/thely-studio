// Real calls to the AI companies, so it's off unless you ask. It costs a few cents. For each key you set:
//   CDE_LIVE=1 ANTHROPIC_API_KEY=... npx vitest run electron/main/agent/live.test.ts
// OPENAI_API_KEY and GEMINI_API_KEY work the same way.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AgentProviderId } from '../../../src/domain/types';
import { createSqliteStore } from '../db/sqliteStore';
import { createDirectApiProvider } from './directApiProvider';
import { createApiKeyStore } from './keyStore';

const KEYS: [AgentProviderId, string | undefined][] = [
  ['claude', process.env['ANTHROPIC_API_KEY']],
  ['codex', process.env['OPENAI_API_KEY']],
  ['antigravity', process.env['GEMINI_API_KEY']],
];

it.runIf(process.env['CDE_LIVE'])('has a key to test with', () => {
  expect(KEYS.some(([, key]) => key), 'No key found. Set ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY in this terminal first.').toBe(true);
});

describe.skipIf(!process.env['CDE_LIVE']).each(KEYS)('live: %s', (provider, key) => {
  it.skipIf(!key).each(['low', 'high'] as const)('saves an idea with a tool, at %s effort', async (effort) => {
    const store = createSqliteStore(':memory:', 'empty');
    const keyStore = createApiKeyStore({ filePath: join(tmpdir(), 'cde-live-none.json'), cipher: { isAvailable: () => true, encrypt: (s) => s, decrypt: (s) => s } });
    const p = createDirectApiProvider({ provider, store, keyStore });
    const result = await p.runTurn({ thread: 'ideas', prompt: 'Save this one idea to my Ideas bank: "Three desk lamps compared".', mode: 'api-key', effort });
    console.log(provider, effort, result.usage, result.text);
    expect(result.changeIds).toHaveLength(1);
    expect(result.text).not.toBe('');
    store.close();
  }, 300_000);
});
