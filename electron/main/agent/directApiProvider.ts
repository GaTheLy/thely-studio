import type { AgentStatus } from '../../../src/api/types';
import type { Store } from '../../../src/api/mock/store';
import type { AgentProviderId } from '../../../src/domain/types';
import { mcpToolsForThread, type McpToolDef } from '../../mcp/tools';
import { serviceToday } from '../clock';
import { runNamedToolAsync } from '../httpTools';
import type { SocialIngestionService } from '../research/services/socialIngestionService';
import { buildSystemPrompt } from './context';
import { loadTurnImage, type TurnImage } from './image';
import type { ApiKeyStore } from './keyStore';
import type { AgentMode, AgentProvider, AgentTurnRequest, AgentTurnResult, AgentTurnUsage } from './provider';

const MAX_TOOL_STEPS = 8;
const TIMEOUT_MS = 90_000;
const MAX_HISTORY_MESSAGES = 20;
const MAX_HISTORY_CHARS = 2_500;

/**
 * Loads prior messages from SQLite for `thread` and normalizes them into strictly
 * alternating user/assistant turns (ending with the current prompt) so Direct API
 * mode has full multi-turn session memory matching CLI mode across Anthropic, OpenAI, and Gemini.
 */
function buildSessionTurns(
  store: Store,
  thread: string,
  currentPrompt: string,
): { role: 'user' | 'assistant'; content: string }[] {
  const all = Object.values(store.read().messages)
    .filter((m) => m.thread === thread && !m.failedPrompt && m.text.trim().length > 0)
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));

  // `sendMessage` persists the current user prompt before calling runTurn; drop that trailing copy so we don't duplicate it.
  const trimmedPrompt = currentPrompt.trim();
  const last = all[all.length - 1];
  if (last && last.role === 'user' && last.text.trim() === trimmedPrompt) {
    all.pop();
  }

  const recent = all.slice(-MAX_HISTORY_MESSAGES);
  const turns: { role: 'user' | 'assistant'; content: string }[] = [];

  for (const m of recent) {
    const role: 'user' | 'assistant' = m.role === 'user' ? 'user' : 'assistant';
    if (turns.length === 0 && role === 'assistant') continue; // Anthropic & Gemini require starting with user
    const raw = m.text.trim();
    const content = raw.length > MAX_HISTORY_CHARS ? `${raw.slice(0, MAX_HISTORY_CHARS)}…` : raw;
    const prev = turns[turns.length - 1];
    if (prev && prev.role === role) {
      prev.content = `${prev.content}\n\n${content}`;
    } else {
      turns.push({ role, content });
    }
  }

  const prev = turns[turns.length - 1];
  if (prev && prev.role === 'user') {
    prev.content = `${prev.content}\n\n${currentPrompt}`;
  } else {
    turns.push({ role: 'user', content: currentPrompt });
  }

  return turns;
}

export const DIRECT_API_MODELS: Record<AgentProviderId, string> = {
  claude: process.env.CDE_ANTHROPIC_MODEL || 'claude-sonnet-5-5',
  codex: process.env.CDE_OPENAI_MODEL || 'gpt-6.2-sol',
  antigravity: process.env.CDE_GEMINI_MODEL || 'gemini-2.5-flash',
};

function directToolsForThread(thread: string): McpToolDef[] {
  return mcpToolsForThread(thread).filter((t) => t.name !== 'make_pieces');
}

const TOOL_LABELS: Record<string, string> = {
  research_topic: 'Saving research brief…',
  save_find: 'Saving find…',
  propose_plan: 'Building schedule proposal…',
  suggest_ideas: 'Preparing ideas…',
  write_brief: 'Updating idea brief…',
  update_idea: 'Updating idea…',
  create_content: 'Creating content…',
  add_output: 'Adding post…',
  reschedule: 'Updating schedule…',
  save_draft: 'Saving draft…',
  suggest_edit: 'Attaching suggestion…',
  propose_variations: 'Generating options…',
  set_shot_list: 'Writing shot list…',
  set_cut_list: 'Setting cut list…',
  add_task: 'Adding task…',
  enter_results: 'Saving 48-hour results…',
  get_analytics: 'Checking analytics…',
  search_workspace: 'Searching workspace…',
  update_strategy: 'Updating strategy…',
  fetch_video_reference: 'Inspecting reference video…',
  ingest_social_url: 'Analyzing social URL…',
  audit_profile: 'Auditing profile…',
};

type FetchLike = typeof fetch;

function providerDisplayName(id: AgentProviderId): string {
  if (id === 'claude') return 'Claude';
  if (id === 'codex') return 'OpenAI';
  return 'Gemini';
}

async function executeTool(
  store: Store,
  thread: string,
  name: string,
  args: Record<string, unknown>,
  changeIds: string[],
  onActivity?: AgentTurnRequest['onActivity'],
  socialService?: SocialIngestionService,
): Promise<{ ok: boolean; result: unknown }> {
  if (name === 'make_pieces') {
    return { ok: false, result: 'make_pieces requires creator approval via propose_plan.' };
  }
  onActivity?.({ phase: 'tool', label: TOOL_LABELS[name] ?? `Running ${name}…` });
  try {
    const res = await runNamedToolAsync(store, name, { ...args, thread, silent: true }, { socialService });
    if (res.change?.id) changeIds.push(res.change.id);
    return {
      ok: true,
      result: {
        ...(res.data !== undefined ? { data: res.data } : {}),
        ...(res.change ? { receipt: res.change.summary, detail: res.change.detail } : {}),
      },
    };
  } catch (err) {
    return { ok: false, result: err instanceof Error ? err.message : String(err) };
  }
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const raw = await res.text();
    const parsed = JSON.parse(raw) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed.error === 'string') return parsed.error;
    if (parsed.error && typeof parsed.error.message === 'string') return parsed.error.message;
    if (typeof parsed.message === 'string') return parsed.message;
    return raw.slice(0, 200) || `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

// ---- Anthropic Messages API ----

async function runAnthropicTurn(
  apiKey: string,
  model: string,
  system: string,
  req: AgentTurnRequest,
  store: Store,
  signal: AbortSignal,
  fetchImpl: FetchLike,
  socialService?: SocialIngestionService,
  image?: TurnImage,
): Promise<AgentTurnResult> {
  const scopedTools = directToolsForThread(req.thread);
  const tools = scopedTools.map((t, idx) => ({
    name: t.name,
    description: t.description,
    input_schema: t.inputSchema,
    ...(idx === scopedTools.length - 1 ? { cache_control: { type: 'ephemeral' } } : {}),
  }));

  type AnthropicBlock =
    | { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }
    | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }
    | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
    | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };

  const sessionTurns = buildSessionTurns(store, req.thread, req.prompt);
  const lastHistoryIdx = sessionTurns.length >= 3 ? sessionTurns.length - 2 : -1;
  const messages: { role: 'user' | 'assistant'; content: string | AnthropicBlock[] }[] = sessionTurns.map((t, idx) =>
    idx === lastHistoryIdx
      ? { role: t.role, content: [{ type: 'text', text: t.content, cache_control: { type: 'ephemeral' } }] }
      : { role: t.role, content: t.content },
  );
  const lastTurn = messages.at(-1);
  if (image && lastTurn && typeof lastTurn.content === 'string') {
    lastTurn.content = [
      { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.base64 } },
      { type: 'text', text: lastTurn.content },
    ];
  }
  const changeIds: string[] = [];
  let inputTokens = 0;
  let outputTokens = 0;
  let cachedInputTokens = 0;
  let finalText = '';

  for (let step = 0; step < MAX_TOOL_STEPS; step++) {
    req.onActivity?.({ phase: 'thinking', label: step === 0 ? 'Thinking…' : 'Reviewing changes…' });
    const body: Record<string, unknown> = {
      model,
      max_tokens: req.effort === 'high' ? 8192 : req.effort === 'low' ? 2048 : 4096,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      tools,
      messages,
    };
    if (req.effort === 'high' && /sonnet|opus/i.test(model)) {
      body.thinking = { type: 'enabled', budget_tokens: 4096 };
    }
    const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Anthropic API error: ${await readErrorMessage(res)}`);

    const data = (await res.json()) as {
      content?: AnthropicBlock[];
      usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
    };
    const cacheRead = data.usage?.cache_read_input_tokens ?? 0;
    inputTokens += (data.usage?.input_tokens ?? 0) + cacheRead + (data.usage?.cache_creation_input_tokens ?? 0);
    cachedInputTokens += cacheRead;
    outputTokens += data.usage?.output_tokens ?? 0;

    const blocks = data.content ?? [];
    const textParts = blocks.filter((b): b is { type: 'text'; text: string } => b.type === 'text').map((b) => b.text);
    if (textParts.length > 0) finalText = textParts.join('\n').trim();

    const toolUses = blocks.filter((b): b is { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> } => b.type === 'tool_use');
    if (toolUses.length === 0) break;

    messages.push({ role: 'assistant', content: blocks });
    const results: AnthropicBlock[] = await Promise.all(
      toolUses.map(async (tu) => {
        const exec = await executeTool(store, req.thread, tu.name, tu.input ?? {}, changeIds, req.onActivity, socialService);
        return {
          type: 'tool_result' as const,
          tool_use_id: tu.id,
          content: JSON.stringify(exec.result),
          ...(exec.ok ? {} : { is_error: true }),
        };
      }),
    );
    messages.push({ role: 'user', content: results });
  }

  return {
    text: finalText || 'Done.',
    changeIds,
    usage: { inputTokens, outputTokens, ...(cachedInputTokens > 0 ? { cachedInputTokens } : {}), provider: 'claude', mode: 'api-key', model },
  };
}

// ---- OpenAI Chat Completions API ----

async function runOpenAiTurn(
  apiKey: string,
  model: string,
  system: string,
  req: AgentTurnRequest,
  store: Store,
  signal: AbortSignal,
  fetchImpl: FetchLike,
  socialService?: SocialIngestionService,
  image?: TurnImage,
): Promise<AgentTurnResult> {
  const tools = directToolsForThread(req.thread).map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.inputSchema,
    },
  }));

  type OpenAiMessage =
    | { role: 'system'; content: string }
    | { role: 'user'; content: string | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[] }
    | { role: 'assistant'; content: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[] }
    | { role: 'tool'; tool_call_id: string; content: string };

  const messages: OpenAiMessage[] = [
    { role: 'system', content: system },
    ...buildSessionTurns(store, req.thread, req.prompt),
  ];
  const lastTurn = messages.at(-1);
  if (image && lastTurn?.role === 'user' && typeof lastTurn.content === 'string') {
    lastTurn.content = [
      { type: 'text', text: lastTurn.content },
      { type: 'image_url', image_url: { url: `data:${image.mediaType};base64,${image.base64}` } },
    ];
  }
  const changeIds: string[] = [];
  let inputTokens = 0;
  let outputTokens = 0;
  let cachedInputTokens = 0;
  let finalText = '';

  for (let step = 0; step < MAX_TOOL_STEPS; step++) {
    req.onActivity?.({ phase: 'thinking', label: step === 0 ? 'Thinking…' : 'Reviewing changes…' });
    const oaiBody: Record<string, unknown> = { model, messages, tools };
    if (req.effort && /^(o1|o3|o4)/i.test(model)) {
      oaiBody.reasoning_effort = req.effort;
    }
    const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(oaiBody),
    });
    if (!res.ok) throw new Error(`OpenAI API error: ${await readErrorMessage(res)}`);

    const data = (await res.json()) as {
      choices?: { message?: { content?: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[] } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
    };
    inputTokens += data.usage?.prompt_tokens ?? 0;
    cachedInputTokens += data.usage?.prompt_tokens_details?.cached_tokens ?? 0;
    outputTokens += data.usage?.completion_tokens ?? 0;

    const msg = data.choices?.[0]?.message;
    if (!msg) break;
    if (msg.content?.trim()) finalText = msg.content.trim();

    const calls = msg.tool_calls ?? [];
    if (calls.length === 0) break;

    messages.push({ role: 'assistant', content: msg.content ?? null, tool_calls: calls });
    for (const tc of calls) {
      let args: Record<string, unknown>;
      try {
        args = JSON.parse(tc.function.arguments || '{}') as Record<string, unknown>;
      } catch {
        args = {};
      }
      const exec = await executeTool(store, req.thread, tc.function.name, args, changeIds, req.onActivity, socialService);
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify(exec.result),
      });
    }
  }

  return {
    text: finalText || 'Done.',
    changeIds,
    usage: { inputTokens, outputTokens, ...(cachedInputTokens > 0 ? { cachedInputTokens } : {}), provider: 'codex', mode: 'api-key', model },
  };
}

// ---- Google Gemini generateContent API ----

async function runGeminiTurn(
  apiKey: string,
  model: string,
  system: string,
  req: AgentTurnRequest,
  store: Store,
  signal: AbortSignal,
  fetchImpl: FetchLike,
  socialService?: SocialIngestionService,
  image?: TurnImage,
): Promise<AgentTurnResult> {
  const functionDeclarations = directToolsForThread(req.thread).map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.inputSchema,
  }));

  type GeminiPart =
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
    | { functionCall: { name: string; args?: Record<string, unknown> } }
    | { functionResponse: { name: string; response: { result: unknown } } };

  const contents: { role: 'user' | 'model'; parts: GeminiPart[] }[] = buildSessionTurns(store, req.thread, req.prompt).map(
    (t) => ({
      role: t.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: t.content }],
    }),
  );
  if (image) contents.at(-1)?.parts.unshift({ inlineData: { mimeType: image.mediaType, data: image.base64 } });
  const changeIds: string[] = [];
  let inputTokens = 0;
  let outputTokens = 0;
  let cachedInputTokens = 0;
  let finalText = '';

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  for (let step = 0; step < MAX_TOOL_STEPS; step++) {
    req.onActivity?.({ phase: 'thinking', label: step === 0 ? 'Thinking…' : 'Reviewing changes…' });
    const gemBody: Record<string, unknown> = {
      systemInstruction: { parts: [{ text: system }] },
      contents,
      tools: [{ functionDeclarations }],
    };
    if (req.effort && /gemini-2\.5/i.test(model)) {
      const budget = req.effort === 'low' ? 0 : req.effort === 'high' ? 8192 : 2048;
      gemBody.generationConfig = { thinkingConfig: { thinkingBudget: budget } };
    }
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(gemBody),
    });
    if (!res.ok) throw new Error(`Gemini API error: ${await readErrorMessage(res)}`);

    const data = (await res.json()) as {
      candidates?: { content?: { parts?: GeminiPart[] } }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; cachedContentTokenCount?: number };
    };
    inputTokens += data.usageMetadata?.promptTokenCount ?? 0;
    cachedInputTokens += data.usageMetadata?.cachedContentTokenCount ?? 0;
    outputTokens += data.usageMetadata?.candidatesTokenCount ?? 0;

    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const textParts = parts
      .filter((p): p is { text: string } => 'text' in p && typeof p.text === 'string')
      .map((p) => p.text);
    if (textParts.length > 0) finalText = textParts.join('\n').trim();

    const calls = parts.filter(
      (p): p is { functionCall: { name: string; args?: Record<string, unknown> } } =>
        'functionCall' in p && Boolean(p.functionCall?.name),
    );
    if (calls.length === 0) break;

    contents.push({ role: 'model', parts });
    const responseParts: GeminiPart[] = await Promise.all(
      calls.map(async (c) => {
        const exec = await executeTool(store, req.thread, c.functionCall.name, c.functionCall.args ?? {}, changeIds, req.onActivity, socialService);
        return {
          functionResponse: {
            name: c.functionCall.name,
            response: { result: exec.result },
          },
        };
      }),
    );
    contents.push({ role: 'user', parts: responseParts });
  }

  return {
    text: finalText || 'Done.',
    changeIds,
    usage: { inputTokens, outputTokens, ...(cachedInputTokens > 0 ? { cachedInputTokens } : {}), provider: 'antigravity', mode: 'api-key', model },
  };
}

/**
 * Lightweight live connection test for an API key (Anthropic, OpenAI, or Gemini).
 */
export async function testDirectApiConnection(
  provider: AgentProviderId,
  apiKey: string,
  opts: { fetchImpl?: FetchLike } = {},
): Promise<{ ok: boolean; detail: string; model?: string }> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const model = DIRECT_API_MODELS[provider];
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 15_000);
  try {
    if (provider === 'claude') {
      const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: ac.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }),
      });
      if (!res.ok) return { ok: false, detail: `Anthropic rejected the key: ${await readErrorMessage(res)}` };
      return { ok: true, detail: `Connected to Anthropic (${model}).`, model };
    }
    if (provider === 'codex') {
      const res = await fetchImpl('https://api.openai.com/v1/models', {
        method: 'GET',
        signal: ac.signal,
        headers: { authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) return { ok: false, detail: `OpenAI rejected the key: ${await readErrorMessage(res)}` };
      return { ok: true, detail: `Connected to OpenAI (${model}).`, model };
    }
    const res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        signal: ac.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
          generationConfig: { maxOutputTokens: 1 },
        }),
      },
    );
    if (!res.ok) return { ok: false, detail: `Gemini rejected the key: ${await readErrorMessage(res)}` };
    return { ok: true, detail: `Connected to Gemini (${model}).`, model };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : 'Connection failed.' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Zero-terminal BYO-AI provider: runs Anthropic, OpenAI, or Gemini directly over HTTPS
 * using the creator's Keychain-stored (or env) API key, with full access to all 19 CDE tools.
 */
export function createDirectApiProvider(opts: {
  provider: AgentProviderId;
  store: Store;
  keyStore: ApiKeyStore;
  socialService?: SocialIngestionService;
  fetchImpl?: FetchLike;
  /** Where staged screenshots live. Needed for turns that carry a picture. */
  workspaceDir?: string;
}): AgentProvider {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const controllers = new Map<string, AbortController>();

  function stop(thread: string) {
    const ac = controllers.get(thread);
    if (ac) {
      ac.abort();
      controllers.delete(thread);
    }
  }

  async function checkStatus(mode: AgentMode): Promise<AgentStatus> {
    const source = opts.keyStore.getSource(opts.provider);
    const hasKey = source !== 'none';
    const label = providerDisplayName(opts.provider);
    const model = DIRECT_API_MODELS[opts.provider];
    return {
      provider: opts.provider,
      installed: true,
      signedIn: hasKey,
      mode,
      detail: hasKey
        ? `${label} API key ready (${source === 'keychain' ? 'saved in macOS Keychain' : 'from environment'} · ${model}).`
        : `Paste your ${label} API key below to run without any terminal setup.`,
    };
  }

  async function runTurn(req: AgentTurnRequest): Promise<AgentTurnResult> {
    const apiKey = opts.keyStore.getKey(opts.provider);
    if (!apiKey) {
      throw new Error(`No ${providerDisplayName(opts.provider)} API key saved yet. Paste your key in Settings › Setup.`);
    }

    if (req.image && !opts.workspaceDir) throw new Error('Pictures are only available in the desktop app.');
    const image = req.image && opts.workspaceDir ? loadTurnImage(opts.workspaceDir, req.image) : undefined;

    stop(req.thread);
    const ac = new AbortController();
    controllers.set(req.thread, ac);
    const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);

    try {
      const system = buildSystemPrompt(opts.store.read(), serviceToday(opts.store), req.thread);
      const model = req.model && req.model !== 'default' ? req.model : DIRECT_API_MODELS[opts.provider];
      if (opts.provider === 'claude') {
        return await runAnthropicTurn(apiKey, model, system, req, opts.store, ac.signal, fetchImpl, opts.socialService, image);
      }
      if (opts.provider === 'codex') {
        return await runOpenAiTurn(apiKey, model, system, req, opts.store, ac.signal, fetchImpl, opts.socialService, image);
      }
      return await runGeminiTurn(apiKey, model, system, req, opts.store, ac.signal, fetchImpl, opts.socialService, image);
    } catch (err) {
      if (ac.signal.aborted) throw new Error('Stopped.', { cause: err });
      throw err;
    } finally {
      clearTimeout(timer);
      if (controllers.get(req.thread) === ac) controllers.delete(req.thread);
    }
  }

  return { id: opts.provider, checkStatus, runTurn, stop };
}

export type { AgentTurnUsage };
