import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { AgentProviderId } from '../../../src/domain/types';

export interface KeyCipher {
  isAvailable(): boolean;
  encrypt(plain: string): string;
  decrypt(blob: string): string;
}

export interface ApiKeyStore {
  getKey(provider: AgentProviderId): string | undefined;
  getSource(provider: AgentProviderId): 'keychain' | 'env' | 'none';
  hasSavedKey(provider: AgentProviderId): boolean;
  maskedKey(provider: AgentProviderId): string | undefined;
  setKey(provider: AgentProviderId, rawKey: string): void;
  deleteKey(provider: AgentProviderId): void;
  getSocialKey(): string | undefined;
  getSocialKeySource(): 'keychain' | 'env' | 'none';
  maskedSocialKey(): string | undefined;
  setSocialKey(rawKey: string): void;
  deleteSocialKey(): void;
}

const ENV_VAR_BY_PROVIDER: Record<AgentProviderId, string> = {
  claude: 'ANTHROPIC_API_KEY',
  codex: 'OPENAI_API_KEY',
  antigravity: 'GEMINI_API_KEY',
};

export function maskSecret(raw: string): string {
  const s = raw.trim();
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 6)}…${s.slice(-4)}`;
}

/**
 * Default cipher backed by Electron's `safeStorage` (macOS Keychain).
 * Loaded lazily so unit tests in plain Node can inject a mock cipher without Electron.
 */
export function createElectronSafeStorageCipher(safeStorage: {
  isEncryptionAvailable(): boolean;
  encryptString(plain: string): Buffer;
  decryptString(encrypted: Buffer): string;
}): KeyCipher {
  return {
    isAvailable: () => safeStorage.isEncryptionAvailable(),
    encrypt: (plain) => safeStorage.encryptString(plain).toString('base64'),
    decrypt: (blob) => safeStorage.decryptString(Buffer.from(blob, 'base64')),
  };
}

/**
 * Stores user-pasted BYO-AI API keys encrypted on disk (`0o600`) via macOS Keychain (`safeStorage`).
 * Never writes plaintext secrets and never exposes full keys to the renderer.
 */
export function createApiKeyStore(opts: {
  filePath: string;
  cipher: KeyCipher;
  env?: NodeJS.ProcessEnv;
}): ApiKeyStore {
  const env = opts.env ?? process.env;

  function readBlobs(): Record<string, string> {
    try {
      if (!existsSync(opts.filePath)) return {};
      const parsed = JSON.parse(readFileSync(opts.filePath, 'utf8')) as unknown;
      if (!parsed || typeof parsed !== 'object') return {};
      return parsed as Record<string, string>;
    } catch {
      return {};
    }
  }

  function writeBlobs(blobs: Record<string, string>): void {
    mkdirSync(dirname(opts.filePath), { recursive: true });
    writeFileSync(opts.filePath, JSON.stringify(blobs, null, 2), { encoding: 'utf8', mode: 0o600 });
    try {
      chmodSync(opts.filePath, 0o600);
    } catch {
      // ignore chmod failures on non-POSIX filesystems
    }
  }

  function readSavedSlot(slot: string): string | undefined {
    const blob = readBlobs()[slot];
    if (!blob) return undefined;
    if (!opts.cipher.isAvailable()) return undefined;
    try {
      const plain = opts.cipher.decrypt(blob).trim();
      return plain || undefined;
    } catch {
      return undefined;
    }
  }

  function writeSlot(slot: string, rawKey: string): void {
    const cleaned = rawKey.trim();
    if (!cleaned) throw new Error('Paste a non-empty API key.');
    if (!opts.cipher.isAvailable()) {
      throw new Error('macOS Keychain encryption is unavailable right now. Set the API key in your environment instead.');
    }
    const blobs = readBlobs();
    blobs[slot] = opts.cipher.encrypt(cleaned);
    writeBlobs(blobs);
  }

  function deleteSlot(slot: string): void {
    const blobs = readBlobs();
    if (!(slot in blobs)) return;
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(blobs)) {
      if (k !== slot && typeof v === 'string') next[k] = v;
    }
    writeBlobs(next);
  }

  function readSavedKey(provider: AgentProviderId): string | undefined {
    return readSavedSlot(provider);
  }

  function readSocialEnvKey(): string | undefined {
    return env['SCRAPECREATORS_API_KEY']?.trim() || undefined;
  }

  function readEnvKey(provider: AgentProviderId): string | undefined {
    const val = env[ENV_VAR_BY_PROVIDER[provider]]?.trim();
    if (val) return val;
    if (provider === 'antigravity') {
      const alt = env.GOOGLE_API_KEY?.trim();
      if (alt) return alt;
    }
    return undefined;
  }

  return {
    getKey(provider) {
      return readSavedKey(provider) ?? readEnvKey(provider);
    },
    getSource(provider) {
      if (readSavedKey(provider)) return 'keychain';
      if (readEnvKey(provider)) return 'env';
      return 'none';
    },
    hasSavedKey(provider) {
      return Boolean(readSavedKey(provider));
    },
    maskedKey(provider) {
      const k = readSavedKey(provider) ?? readEnvKey(provider);
      return k ? maskSecret(k) : undefined;
    },
    setKey(provider, rawKey) {
      writeSlot(provider, rawKey);
    },
    deleteKey(provider) {
      deleteSlot(provider);
    },
    getSocialKey() {
      return readSavedSlot('scrapecreators') ?? readSocialEnvKey();
    },
    getSocialKeySource() {
      if (readSavedSlot('scrapecreators')) return 'keychain';
      if (readSocialEnvKey()) return 'env';
      return 'none';
    },
    maskedSocialKey() {
      const k = readSavedSlot('scrapecreators') ?? readSocialEnvKey();
      return k ? maskSecret(k) : undefined;
    },
    setSocialKey(rawKey) {
      writeSlot('scrapecreators', rawKey);
    },
    deleteSocialKey() {
      deleteSlot('scrapecreators');
    },
  };
}
