import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiKeyStore, maskSecret, type KeyCipher } from './keyStore';

const fakeCipher: KeyCipher = {
  isAvailable: () => true,
  encrypt: (plain) => Buffer.from(`enc:${plain}`, 'utf8').toString('base64'),
  decrypt: (blob) => {
    const decoded = Buffer.from(blob, 'base64').toString('utf8');
    if (!decoded.startsWith('enc:')) throw new Error('bad blob');
    return decoded.slice(4);
  },
};

describe('ApiKeyStore (P0.1 Keychain BYO-AI storage)', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  it('encrypts keys on disk (never plaintext), masks them, and deletes cleanly', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cde-keys-'));
    dirs.push(dir);
    const filePath = join(dir, 'keys.json');
    const store = createApiKeyStore({ filePath, cipher: fakeCipher, env: {} });

    expect(store.getKey('claude')).toBeUndefined();
    expect(store.getSource('claude')).toBe('none');

    store.setKey('claude', 'sk-ant-api03-secret-token-1234');
    expect(store.getKey('claude')).toBe('sk-ant-api03-secret-token-1234');
    expect(store.getSource('claude')).toBe('keychain');
    expect(store.hasSavedKey('claude')).toBe(true);
    expect(store.maskedKey('claude')).toBe('sk-ant…1234');

    const rawOnDisk = readFileSync(filePath, 'utf8');
    expect(rawOnDisk).not.toContain('sk-ant-api03-secret-token-1234');

    store.deleteKey('claude');
    expect(store.getKey('claude')).toBeUndefined();
    expect(store.hasSavedKey('claude')).toBe(false);
  });

  it('falls back to environment variables when no Keychain key is saved', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cde-keys-'));
    dirs.push(dir);
    const store = createApiKeyStore({
      filePath: join(dir, 'keys.json'),
      cipher: fakeCipher,
      env: { OPENAI_API_KEY: 'sk-proj-env-key-9999', GEMINI_API_KEY: 'AIzaSy-env-gem-8888' },
    });

    expect(store.getKey('codex')).toBe('sk-proj-env-key-9999');
    expect(store.getSource('codex')).toBe('env');
    expect(store.hasSavedKey('codex')).toBe(false);
    expect(store.getKey('antigravity')).toBe('AIzaSy-env-gem-8888');
    expect(maskSecret('short')).toBe('••••••••');
  });
});
