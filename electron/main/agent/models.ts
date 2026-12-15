import { query, type ModelInfo } from '@anthropic-ai/claude-agent-sdk';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AgentProviderId } from '../../../src/domain/types';
import { modelsForProvider, type ModelOption } from '../../../src/domain/workspace';
import { buildAgyEnv, findAgyExecutable } from './antigravityProvider';
import { buildClaudeEnv, findClaudeExecutable } from './claudeProvider';
import type { ApiKeyStore } from './keyStore';
import type { AgentMode } from './provider';

const execFileAsync = promisify(execFile);
const CACHE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8_000;

interface CacheEntry {
  at: number;
  models: ModelOption[];
}

const cache = new Map<string, CacheEntry>();

function shortLabelFromDisplay(label: string): string {
  return label
    .replace(/^Claude\s+/i, '')
    .replace(/^Gemini\s+/i, 'Gemini ')
    .replace(/\s*\((Low|Medium|High|XHigh)\)$/i, '')
    .trim();
}

export function parseAgyModelsOutput(stdout: string): ModelOption[] {
  const seenFamilies = new Set<string>();
  const out: ModelOption[] = [];
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^fetching/i.test(line)) continue;
    const parts = line.split(/\t+|\s{2,}/);
    const id = parts[0]?.trim();
    if (!id) continue;
    const rawDisplay = parts[1]?.trim() || id;
    const cleanLabel = rawDisplay.replace(/\s*\((Low|Medium|High|XHigh|Max)\)$/i, '').trim();
    const familyKey = cleanLabel.toLowerCase();
    // Deduplicate effort variants (e.g. gemini-4-neon-low/medium/high) so the effort slider controls effort cleanly.
    if (seenFamilies.has(familyKey)) continue;
    seenFamilies.add(familyKey);
    out.push({
      id,
      label: cleanLabel,
      shortLabel: shortLabelFromDisplay(cleanLabel),
      note: id,
    });
  }
  return out;
}

async function fetchJson(url: string, headers: Record<string, string>): Promise<unknown> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'GET', headers, signal: ac.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAnthropicModels(apiKey: string): Promise<ModelOption[]> {
  const data = (await fetchJson('https://api.anthropic.com/v1/models?limit=30', {
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
  })) as { data?: { id?: string; display_name?: string }[] };
  const rows = (data.data ?? []).filter((m): m is { id: string; display_name?: string } => typeof m.id === 'string');
  if (rows.length === 0) return modelsForProvider('claude', 'api-key');
  return [
    { id: 'default', label: 'Default (Latest)', shortLabel: 'Latest', note: 'Recommended Anthropic default' },
    ...rows.slice(0, 12).map((m) => {
      const label = m.display_name?.trim() || m.id;
      return { id: m.id, label, shortLabel: shortLabelFromDisplay(label), note: 'Live from Anthropic API' };
    }),
  ];
}

async function fetchOpenAiModels(apiKey: string): Promise<ModelOption[]> {
  const data = (await fetchJson('https://api.openai.com/v1/models', {
    authorization: `Bearer ${apiKey}`,
  })) as { data?: { id?: string; created?: number }[] };
  const rows = (data.data ?? [])
    .filter(
      (m): m is { id: string; created?: number } =>
        typeof m.id === 'string' &&
        /^(gpt-6|gpt-5|gpt-4\.1|gpt-4o|o1|o3|o4|codex)/i.test(m.id) &&
        !/audio|realtime|transcribe|tts|image|search|instruct/i.test(m.id),
    )
    .sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
  if (rows.length === 0) return modelsForProvider('codex', 'api-key');
  return [
    { id: 'default', label: 'Default (Latest)', shortLabel: 'Latest', note: 'Recommended OpenAI default' },
    ...rows.slice(0, 12).map((m) => ({
      id: m.id,
      label: m.id,
      shortLabel: m.id,
      note: 'Live from OpenAI API',
    })),
  ];
}

async function fetchGeminiApiModels(apiKey: string): Promise<ModelOption[]> {
  const data = (await fetchJson(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
    {},
  )) as { models?: { name?: string; displayName?: string; supportedGenerationMethods?: string[] }[] };
  const rows = (data.models ?? [])
    .filter(
      (m): m is { name: string; displayName?: string; supportedGenerationMethods?: string[] } =>
        typeof m.name === 'string' &&
        m.name.includes('gemini-') &&
        Boolean(m.supportedGenerationMethods?.includes('generateContent')) &&
        !/embedding|vision|aqa|tts|image/i.test(m.name),
    )
    .reverse();
  if (rows.length === 0) return modelsForProvider('antigravity', 'api-key');
  return [
    { id: 'default', label: 'Default (Latest)', shortLabel: 'Latest', note: 'Recommended Gemini API default' },
    ...rows.slice(0, 12).map((m) => {
      const id = m.name.replace(/^models\//, '');
      const label = m.displayName?.trim() || id;
      return { id, label, shortLabel: shortLabelFromDisplay(label), note: 'Live from Gemini API' };
    }),
  ];
}

export function mapClaudeModelInfos(list: ModelInfo[]): ModelOption[] {
  const seen = new Set<string>();
  const out: ModelOption[] = [];
  for (const m of list) {
    const id = (m.resolvedModel || m.value || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const label = (m.displayName || id).trim();
    out.push({
      id,
      label,
      shortLabel: shortLabelFromDisplay(label),
      note: m.description?.trim() || id,
    });
  }
  return out;
}

/** Called opportunistically from ClaudeProvider whenever a live session initializes. */
export function cacheClaudeCliModels(list: ModelInfo[]): void {
  const mapped = mapClaudeModelInfos(list);
  if (mapped.length > 0) {
    cache.set('claude:plan', { at: Date.now(), models: mapped });
  }
}

async function fetchClaudeCliModels(): Promise<ModelOption[]> {
  const claudePath = findClaudeExecutable();
  if (!claudePath) return [];
  const abortController = new AbortController();
  const timer = setTimeout(() => abortController.abort(), FETCH_TIMEOUT_MS);
  const q = query({
    prompt: '',
    options: {
      pathToClaudeCodeExecutable: claudePath,
      settingSources: [],
      permissionMode: 'dontAsk',
      env: buildClaudeEnv('plan'),
      abortController,
    },
  });
  try {
    const list = await q.supportedModels();
    return mapClaudeModelInfos(list);
  } finally {
    clearTimeout(timer);
    abortController.abort();
    q.close();
  }
}

/**
 * Dynamically discovers the latest available models for the active provider & mode
 * (via `agy models` for Antigravity CLI, `supportedModels()` from Claude Agent SDK for Claude CLI,
 * official `/models` REST APIs for Direct API keys, and OpenAI `/models` when available).
 */
export async function listLiveProviderModels(
  provider: AgentProviderId,
  mode: AgentMode,
  keyStore?: ApiKeyStore,
  opts: { force?: boolean } = {},
): Promise<ModelOption[]> {
  const cacheKey = `${provider}:${mode}`;
  const hit = cache.get(cacheKey);
  if (!opts.force && hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return hit.models;
  }

  let models: ModelOption[] | undefined;
  try {
    if (mode === 'api-key') {
      const key = keyStore?.getKey(provider);
      if (key) {
        if (provider === 'claude') models = await fetchAnthropicModels(key);
        else if (provider === 'codex') models = await fetchOpenAiModels(key);
        else models = await fetchGeminiApiModels(key);
      }
    } else if (provider === 'claude') {
      const cliModels = await fetchClaudeCliModels();
      if (cliModels.length > 0) models = cliModels;
    } else if (provider === 'antigravity') {
      const agy = findAgyExecutable();
      if (agy) {
        const { stdout } = await execFileAsync(agy, ['models'], {
          env: buildAgyEnv(),
          timeout: FETCH_TIMEOUT_MS,
          maxBuffer: 512 * 1024,
        });
        const parsed = parseAgyModelsOutput(stdout);
        if (parsed.length > 0) models = parsed;
      }
    } else if (provider === 'codex') {
      const key = keyStore?.getKey('codex');
      if (key) models = await fetchOpenAiModels(key);
    }
  } catch {
    // Fall back gracefully to curated evergreen list if offline or CLI unavailable
  }

  const resolved = models && models.length > 0 ? models : modelsForProvider(provider, mode);
  cache.set(cacheKey, { at: Date.now(), models: resolved });
  return resolved;
}
