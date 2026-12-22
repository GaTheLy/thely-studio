import type { AgentStatus } from '../../../src/api/types';
import type { Store } from '../../../src/api/mock/store';
import type { AgentProviderId } from '../../../src/domain/types';
import { mcpToolsForThread, type McpToolDef } from '../../mcp/tools';
import { serviceToday } from '../clock';
import { runNamedToolAsync } from '../httpTools';
import type { SocialIngestionService } from '../research/services/socialIngestionService';
import { buildSystemPrompt } from './context';
import { claudeAdapter, geminiAdapter, openAiAdapter, type AdapterInput, type DirectAdapter, type PostJson, type SessionTurn } from './directAdapters';
import { loadTurnImage } from './image';
import type { ApiKeyStore } from './keyStore';
import type { AgentMode, AgentProvider, AgentTurnRequest, AgentTurnResult, AgentTurnUsage } from './provider';

const MAX_TOOL_STEPS = 8;
/** How long one request may take. A long script takes minutes; Node's fetch gives up at 5. */
const STEP_TIMEOUT_MS = 240_000;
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
): SessionTurn[] {
  const all = Object.values(store.read().messages)
    .filter((m) => m.thread === thread && !m.failedPrompt && !m.waiting && m.text.trim().length > 0)
    // Times are to the minute. Messages in the same minute keep the order they were saved in.
    .sort((a, b) => a.at.localeCompare(b.at));

  // `sendMessage` persists the current user prompt before calling runTurn; drop that trailing copy so we don't duplicate it.
  const trimmedPrompt = currentPrompt.trim();
  const last = all[all.length - 1];
  if (last && last.role === 'user' && last.text.trim() === trimmedPrompt) {
    all.pop();
  }

  const recent = all.slice(-MAX_HISTORY_MESSAGES);
  const turns: SessionTurn[] = [];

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
  antigravity: process.env.CDE_GEMINI_MODEL || 'gemini-3.8-flash',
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

const ADAPTERS: Record<AgentProviderId, (input: AdapterInput) => DirectAdapter> = {
  claude: claudeAdapter,
  codex: openAiAdapter,
  antigravity: geminiAdapter,
};

const WRAP_UP =
  "You've used all the tool steps for this turn, so you can't call tools now. In two or three sentences, tell the creator what you finished and what is still left to do.";

/**
 * Asks the model, runs the tools it calls, and asks again, up to MAX_TOOL_STEPS. Then one last request
 * without tools, so the turn ends with what was done. Changes already saved keep their receipts, even if
 * a later step fails.
 */
async function runToolLoop(opts: {
  adapter: DirectAdapter;
  provider: AgentProviderId;
  model: string;
  req: AgentTurnRequest;
  store: Store;
  signal: AbortSignal;
  socialService?: SocialIngestionService;
}): Promise<AgentTurnResult> {
  const { adapter, provider, model, req, store, signal, socialService } = opts;
  const name = providerDisplayName(provider);
  const changeIds: string[] = [];
  const usage: AgentTurnUsage = { inputTokens: 0, outputTokens: 0, provider, mode: 'api-key', model };
  let cached = 0;
  let text = '';
  let ranTool = false;
  const agentMessages = () => Object.values(store.read().messages).filter((m) => m.thread === req.thread && m.role === 'agent').length;
  const messagesBefore = agentMessages();
  const end = (note?: string): AgentTurnResult => ({
    text: [text, note].filter(Boolean).join('\n\n') || (ranTool ? 'Done.' : 'No reply received.'),
    changeIds,
    usage: { ...usage, ...(cached > 0 ? { cachedInputTokens: cached } : {}) },
  });

  try {
    for (let step = 0; step <= MAX_TOOL_STEPS; step++) {
      const last = step === MAX_TOOL_STEPS;
      req.onActivity?.({ phase: 'thinking', label: step === 0 ? 'Thinking…' : 'Reviewing changes…' });
      const r = await adapter.step(last ? WRAP_UP : undefined);
      usage.inputTokens += r.inputTokens;
      usage.outputTokens += r.outputTokens;
      cached += r.cachedInputTokens;
      if (r.text) text = r.text;
      if (r.stopped === 'declined') return end(`${name} declined this request, so I stopped here. Try wording it differently.`);
      if (r.stopped === 'cut-off') {
        return end('That reply was cut off because it got too long. Ask for a smaller part, such as one section at a time.');
      }
      if (last || r.calls.length === 0) break;
      ranTool = true;
      adapter.addResults(
        await Promise.all(
          r.calls.map(async (call) => ({
            call,
            ...(call.args
              ? await executeTool(store, req.thread, call.name, call.args, changeIds, req.onActivity, socialService)
              : { ok: false, result: 'The arguments were not valid JSON. Send them again.' }),
          })),
        ),
      );
    }
    return end();
  } catch (err) {
    // A failed turn offers Retry, which would save everything (or post a card) a second time. Keep what's done and say why it stopped.
    if (changeIds.length === 0 && agentMessages() === messagesBefore) throw err;
    return end(signal.aborted ? 'Stopped.' : `I stopped partway: ${err instanceof Error ? err.message : String(err)}`);
  }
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
 * using the creator's Keychain-stored (or env) API key, with the same CDE tools as plan mode.
 */
export function createDirectApiProvider(opts: {
  provider: AgentProviderId;
  store: Store;
  keyStore: ApiKeyStore;
  socialService?: SocialIngestionService;
  fetchImpl?: FetchLike;
  /** Where staged screenshots live. Needed for turns that carry a picture. */
  workspaceDir?: string;
  stepTimeoutMs?: number;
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

    const label = providerDisplayName(opts.provider);
    const post: PostJson = async (url, headers, body) => {
      const timeout = AbortSignal.timeout(opts.stepTimeoutMs ?? STEP_TIMEOUT_MS);
      try {
        const res = await fetchImpl(url, {
          method: 'POST',
          signal: AbortSignal.any([ac.signal, timeout]),
          headers: { 'content-type': 'application/json', ...headers },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error(`${label} API error: ${await readErrorMessage(res)}`);
        return (await res.json()) as unknown;
      } catch (err) {
        if (timeout.aborted && !ac.signal.aborted) throw new Error(`${label} took too long to answer. Try again, or ask for a smaller part.`, { cause: err });
        throw err;
      }
    };

    try {
      // Gemini 2.x is retired, but someone may have picked it before.
      const picked = req.model && req.model !== 'default' && !/^gemini-2\./i.test(req.model) ? req.model : undefined;
      const model = picked ?? DIRECT_API_MODELS[opts.provider];
      const adapter = ADAPTERS[opts.provider]({
        apiKey,
        model,
        system: buildSystemPrompt(opts.store.read(), serviceToday(opts.store), req.thread),
        turns: buildSessionTurns(opts.store, req.thread, req.prompt),
        tools: directToolsForThread(req.thread),
        effort: req.effort,
        image,
        post,
      });
      return await runToolLoop({ adapter, provider: opts.provider, model, req, store: opts.store, signal: ac.signal, socialService: opts.socialService });
    } catch (err) {
      if (ac.signal.aborted) throw new Error('Stopped.', { cause: err });
      throw err;
    } finally {
      if (controllers.get(req.thread) === ac) controllers.delete(req.thread);
    }
  }

  return { id: opts.provider, checkStatus, runTurn, stop };
}

export type { AgentTurnUsage };
