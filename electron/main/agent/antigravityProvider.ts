import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { AgentActivity, AgentStatus } from '../../../src/api/types';
import { serviceToday } from '../clock';
import type { SqliteStore } from '../db/sqliteStore';
import { activityForTool } from './activity';
import { buildSystemPrompt } from './context';
import type { AgentMode, AgentProvider, AgentTurnRequest, AgentTurnResult } from './provider';

/** Resolves the `agy` (Google Antigravity) CLI binary even when CDE is launched from Finder. */
export function findAgyExecutable(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const pathDirs = (env['PATH'] ?? '').split(':').filter(Boolean);
  const home = homedir();
  const candidates = [
    ...pathDirs.map((d) => join(d, 'agy')),
    join(home, '.local', 'bin', 'agy'),
    '/opt/homebrew/bin/agy',
    '/usr/local/bin/agy',
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return undefined;
}

const execFileAsync = promisify(execFile);

export function hasAgyCredentials(home: string = homedir()): boolean {
  return (
    existsSync(join(home, '.gemini', 'antigravity-cli')) ||
    existsSync(join(home, '.gemini', 'oauth_creds.json')) ||
    existsSync(join(home, '.config', 'agy'))
  );
}

/** Runs official `agy login --status` (exits 0 when signed in, 1 otherwise). */
async function checkAgyCliLoggedIn(agyPath: string): Promise<boolean> {
  try {
    await execFileAsync(agyPath, ['login', '--status'], {
      env: buildAgyEnv(),
      timeout: 4_000,
    });
    return true;
  } catch {
    return false;
  }
}

export interface BuildAgyArgsParams {
  prompt: string;
  resumeSessionId?: string;
  model?: string;
  effort?: string;
}

/**
 * Writes a workspace-scoped Antigravity plugin inside CDE's isolated agent-workspace
 * (`.agents/plugins/cde/`) so `agy` discovers the `cde` MCP server without modifying
 * the user's global `~/.gemini/config/mcp_config.json`.
 */
export function writeAgyMcpPlugin(
  workspaceDir: string,
  params: { thread: string; apiInfoPath: string; mcpScriptPath: string },
): void {
  const pluginDir = join(workspaceDir, '.agents', 'plugins', 'cde');
  mkdirSync(pluginDir, { recursive: true });
  writeFileSync(join(pluginDir, 'plugin.json'), JSON.stringify({ name: 'cde' }, null, 2));
  writeFileSync(
    join(pluginDir, 'mcp_config.json'),
    JSON.stringify(
      {
        mcpServers: {
          cde: {
            command: process.execPath,
            args: [params.mcpScriptPath],
            env: {
              ELECTRON_RUN_AS_NODE: '1',
              CDE_API_INFO: params.apiInfoPath,
              CDE_THREAD: params.thread,
              CDE_SILENT_RECEIPTS: '1',
            },
          },
        },
      },
      null,
      2,
    ),
  );
}

/** Pure CLI argument builder for `agy -p --output-format stream-json --sandbox --mode auto`. */
export function buildAgyArgs(params: BuildAgyArgsParams): string[] {
  const args = [
    '-p',
    params.prompt,
    '--output-format',
    'stream-json',
    '--sandbox',
    '--mode',
    'auto',
    '--dangerously-skip-permissions',
    '--disable-slash-commands',
  ];
  if (params.model && params.model !== 'default') {
    args.push('--model', params.model);
  }
  if (params.effort) {
    args.push('--effort', params.effort);
  }
  if (params.resumeSessionId) {
    args.push('--resume', params.resumeSessionId);
  }
  return args;
}

export function buildAgyEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const home = homedir();
  const extra = [join(home, '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', join(home, '.npm-global', 'bin')];
  const current = (baseEnv['PATH'] ?? '').split(':').filter(Boolean);
  return { ...baseEnv, PATH: [...new Set([...current, ...extra])].join(':') };
}

export interface ParsedAgyEvent {
  sessionId?: string;
  activity?: AgentActivity;
  text?: string;
  delta?: boolean;
  error?: string;
  usage?: { inputTokens: number; outputTokens: number; cachedInputTokens?: number };
  /** `'step'` = single LLM step in the current turn; `'result'` = cumulative conversation usage fallback. */
  usageScope?: 'step' | 'result';
}

function extractUsage(raw: unknown): { inputTokens: number; outputTokens: number; cachedInputTokens?: number } | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const u = raw as Record<string, unknown>;
  const details =
    u.prompt_tokens_details && typeof u.prompt_tokens_details === 'object'
      ? (u.prompt_tokens_details as Record<string, unknown>)
      : u.input_tokens_details && typeof u.input_tokens_details === 'object'
        ? (u.input_tokens_details as Record<string, unknown>)
        : undefined;
  // `agy` (`cache_read_tokens`), Claude (`cache_read_input_tokens`), and Codex (`cached_input_tokens`)
  // report `input_tokens` as *uncached* input tokens, separate from cached tokens.
  const exclusiveCached =
    typeof u.cache_read_tokens === 'number'
      ? u.cache_read_tokens
      : typeof u.cache_read_input_tokens === 'number'
        ? u.cache_read_input_tokens
        : typeof u.cached_input_tokens === 'number'
          ? u.cached_input_tokens
          : undefined;
  // Gemini API (`cachedContentTokenCount`) and OpenAI (`prompt_tokens_details.cached_tokens`)
  // already include cached tokens inside `promptTokenCount` / `prompt_tokens`.
  const inclusiveCached =
    typeof u.cachedContentTokenCount === 'number'
      ? u.cachedContentTokenCount
      : typeof details?.cached_tokens === 'number'
        ? details.cached_tokens
        : typeof u.cached_tokens === 'number'
          ? u.cached_tokens
          : 0;
  const cachedTok = exclusiveCached ?? inclusiveCached;
  const baseIn =
    typeof u.input_tokens === 'number'
      ? u.input_tokens
      : typeof u.prompt_tokens === 'number'
        ? u.prompt_tokens
        : typeof u.promptTokenCount === 'number'
          ? u.promptTokenCount
          : 0;
  const inTok = exclusiveCached !== undefined ? baseIn + exclusiveCached : Math.max(baseIn, cachedTok);
  const outTok =
    typeof u.output_tokens === 'number'
      ? u.output_tokens
      : typeof u.completion_tokens === 'number'
        ? u.completion_tokens
        : typeof u.candidatesTokenCount === 'number'
          ? u.candidatesTokenCount
          : 0;
  return inTok > 0 || outTok > 0 || cachedTok > 0
    ? { inputTokens: inTok, outputTokens: outTok, ...(cachedTok > 0 ? { cachedInputTokens: cachedTok } : {}) }
    : undefined;
}

/** Parses one NDJSON line emitted by `agy -p --output-format stream-json`. */
export function parseAgyEventLine(line: string): ParsedAgyEvent | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('{')) return null;
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return null;
  }

  const out: ParsedAgyEvent = {};
  if (typeof obj.conversation_id === 'string' && obj.conversation_id) {
    out.sessionId = obj.conversation_id;
  } else if (typeof obj.session_id === 'string' && obj.session_id) {
    out.sessionId = obj.session_id;
  }

  // Native `agy --output-format stream-json` envelope: { event: "init" | "step_update" | "result", ... }
  if (typeof obj.event === 'string') {
    if (obj.event === 'step_update' && obj.step_update && typeof obj.step_update === 'object') {
      const su = obj.step_update as Record<string, unknown>;
      if (typeof su.conversation_id === 'string' && su.conversation_id) {
        out.sessionId = su.conversation_id;
      }
      const stepType = typeof su.step_type === 'string' ? su.step_type : '';
      if (stepType === 'agent_response') {
        if (typeof su.text_delta === 'string' && su.text_delta.length > 0) {
          out.text = su.text_delta;
          out.delta = true;
          out.activity = { phase: 'writing', label: 'Writing a reply…' };
        }
      } else if (stepType.includes('tool') || stepType.includes('mcp')) {
        const toolName =
          typeof su.tool_name === 'string'
            ? su.tool_name
            : typeof su.name === 'string'
              ? su.name
              : stepType;
        out.activity = activityForTool(toolName);
      } else if (stepType.includes('think') || stepType.includes('plan')) {
        out.activity = { phase: 'thinking', label: 'Thinking…' };
      }
      if (su.state === 'DONE' || su.state === undefined) {
        const suUsage = extractUsage(su.usage ?? su.token_usage);
        if (suUsage) {
          out.usage = suUsage;
          out.usageScope = 'step';
        }
      }
      return Object.keys(out).length > 0 ? out : null;
    }

    if (obj.event === 'result' && obj.result && typeof obj.result === 'object') {
      const res = obj.result as Record<string, unknown>;
      if (typeof res.conversation_id === 'string' && res.conversation_id) {
        out.sessionId = res.conversation_id;
      }
      if (typeof res.status === 'string' && res.status !== 'SUCCESS') {
        out.error =
          typeof res.error === 'string'
            ? res.error
            : typeof res.message === 'string'
              ? res.message
              : `Antigravity finished with status ${res.status}.`;
        return out;
      }
      if (typeof res.response === 'string' && res.response.trim()) {
        out.text = res.response.trim();
        out.activity = { phase: 'writing', label: 'Writing a reply…' };
      }
      const resUsage = extractUsage(res.usage ?? res.token_usage ?? obj.usage ?? obj.usageMetadata);
      if (resUsage) {
        out.usage = resUsage;
        out.usageScope = 'result';
      }
      return Object.keys(out).length > 0 ? out : null;
    }

    if (obj.event === 'error') {
      out.error =
        typeof obj.error === 'string'
          ? obj.error
          : typeof obj.message === 'string'
            ? obj.message
            : 'Antigravity returned an error.';
      return out;
    }

    return Object.keys(out).length > 0 ? out : null;
  }

  if (obj.type === 'error' || obj.is_error === true) {
    out.error =
      typeof obj.error === 'string'
        ? obj.error
        : typeof obj.message === 'string'
          ? obj.message
          : typeof obj.result === 'string'
            ? obj.result
            : 'Antigravity returned an error.';
    return out;
  }

  if (obj.type === 'tool_use' || obj.type === 'tool_call') {
    const name = typeof obj.name === 'string' ? obj.name : typeof obj.tool === 'string' ? obj.tool : '';
    if (name) out.activity = activityForTool(name);
  } else if (obj.type === 'result' && typeof obj.result === 'string' && obj.result.trim()) {
    out.text = obj.result.trim();
    out.activity = { phase: 'writing', label: 'Writing a reply…' };
  } else if (obj.type === 'assistant' || obj.type === 'message') {
    // Ignore echoed user/system messages so we never repeat the prompt back into the chat thread.
    if (obj.role === 'user' || obj.role === 'system') return Object.keys(out).length > 0 ? out : null;
    const isDelta = obj.delta === true;
    const msg = (obj.message && typeof obj.message === 'object' ? obj.message : obj) as Record<string, unknown>;
    if (msg.role === 'user' || msg.role === 'system') return Object.keys(out).length > 0 ? out : null;
    if (typeof msg.text === 'string' && msg.text.length > 0) {
      out.text = isDelta ? msg.text : msg.text.trim();
      if (isDelta) out.delta = true;
      out.activity = { phase: 'writing', label: 'Writing a reply…' };
    } else if (typeof msg.content === 'string' && msg.content.length > 0) {
      out.text = isDelta ? msg.content : msg.content.trim();
      if (isDelta) out.delta = true;
      out.activity = { phase: 'writing', label: 'Writing a reply…' };
    } else if (Array.isArray(msg.content)) {
      const texts: string[] = [];
      for (const b of msg.content) {
        if (!b || typeof b !== 'object') continue;
        const block = b as { type?: unknown; name?: unknown; text?: unknown };
        if (block.type === 'tool_use' && typeof block.name === 'string') {
          out.activity = activityForTool(block.name);
        } else if (block.type === 'thinking' && !out.activity) {
          out.activity = { phase: 'thinking', label: 'Thinking…' };
        } else if (block.type === 'text' && typeof block.text === 'string') {
          texts.push(block.text);
        }
      }
      if (texts.length) {
        out.text = texts.join('\n').trim();
        if (!out.activity) out.activity = { phase: 'writing', label: 'Writing a reply…' };
      }
    }
  }

  return Object.keys(out).length > 0 ? out : null;
}

export function translateAgyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/abort/i.test(raw)) return 'Stopped.';
  if (/ENOENT|not found/i.test(raw)) {
    return 'Google Antigravity CLI (`agy`) is not installed on this Mac yet. Install it, then try again.';
  }
  if (/401|auth|login|unauthorized|sign in/i.test(raw)) {
    return 'Antigravity is signed out. Open Terminal, run `agy login`, then try again.';
  }
  if (/429|rate limit|quota/i.test(raw)) {
    return 'Antigravity is temporarily rate-limited. Wait a moment and try again.';
  }
  return raw || "Couldn't reach Antigravity. Check Workspace > Setup.";
}

export interface AntigravityProviderOptions {
  store: SqliteStore;
  workspaceDir: string;
  apiInfoPath: string;
  mcpScriptPath: string;
}

/**
 * Google Antigravity provider (`agy -p --output-format stream-json --sandbox`),
 * sharing CDE's isolated agent-workspace, cde-mcp tools, receipts, and Undo.
 */
export function createAntigravityProvider(opts: AntigravityProviderOptions): AgentProvider {
  const running = new Map<string, AbortController>();

  async function checkStatus(mode: AgentMode): Promise<AgentStatus> {
    const agyPath = findAgyExecutable();
    if (!agyPath) {
      return {
        provider: 'antigravity',
        installed: false,
        signedIn: false,
        mode,
        detail: 'Google Antigravity CLI (`agy`) not found on this Mac. Install it, then press Check again.',
      };
    }
    const signedIn = await checkAgyCliLoggedIn(agyPath);
    return {
      provider: 'antigravity',
      installed: true,
      signedIn,
      mode,
      executablePath: agyPath,
      detail: signedIn
        ? 'You signed in through Antigravity itself. TheLy never sees your login.'
        : 'Signed out. Open Terminal, run `agy login`, then press Recheck.',
    };
  }

  async function runTurn(req: AgentTurnRequest): Promise<AgentTurnResult> {
    const agyPath = findAgyExecutable();
    if (!agyPath) {
      throw new Error(translateAgyError(new Error('ENOENT')));
    }

    const prev = running.get(req.thread);
    if (prev) prev.abort();

    const abortController = new AbortController();
    running.set(req.thread, abortController);
    mkdirSync(opts.workspaceDir, { recursive: true });
    req.onActivity?.({ phase: 'thinking', label: 'Thinking…' });

    const beforeChangeIds = new Set(Object.keys(opts.store.read().changes));
    const beforeMessageIds = new Set(Object.keys(opts.store.read().messages));
    const systemPrompt = buildSystemPrompt(opts.store.read(), serviceToday(opts.store), req.thread);
    const fullPrompt = `${systemPrompt}\n\nCreator message:\n${req.prompt}`;

    const execute = (
      resumeSessionId: string | undefined,
    ): Promise<{ text: string; inputTokens: number; outputTokens: number; cachedInputTokens: number }> =>
      new Promise((resolve, reject) => {
        writeAgyMcpPlugin(opts.workspaceDir, {
          thread: req.thread,
          apiInfoPath: opts.apiInfoPath,
          mcpScriptPath: opts.mcpScriptPath,
        });
        const args = buildAgyArgs({
          prompt: fullPrompt,
          resumeSessionId,
          model: req.model,
          effort: req.effort,
        });

        const child = spawn(agyPath, args, {
          cwd: opts.workspaceDir,
          stdio: ['ignore', 'pipe', 'pipe'],
          env: buildAgyEnv(),
        });

        const onAbort = () => child.kill('SIGTERM');
        abortController.signal.addEventListener('abort', onAbort, { once: true });

        let buf = '';
        let stderr = '';
        let finalText = '';
        let sawStepUsage = false;
        let stepIn = 0;
        let stepOut = 0;
        let stepCached = 0;
        let resultIn = 0;
        let resultOut = 0;
        let resultCached = 0;
        let streamError: string | undefined;

        const recordUsage = (ev: ParsedAgyEvent) => {
          if (!ev.usage) return;
          if (ev.usageScope === 'step') {
            sawStepUsage = true;
            stepIn += ev.usage.inputTokens;
            stepOut += ev.usage.outputTokens;
            stepCached += ev.usage.cachedInputTokens ?? 0;
          } else {
            resultIn = ev.usage.inputTokens;
            resultOut = ev.usage.outputTokens;
            resultCached = ev.usage.cachedInputTokens ?? 0;
          }
        };

        const resolveUsage = () =>
          sawStepUsage
            ? { inputTokens: stepIn, outputTokens: stepOut, cachedInputTokens: stepCached }
            : { inputTokens: resultIn, outputTokens: resultOut, cachedInputTokens: resultCached };

        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (chunk: string) => {
          buf += chunk;
          const lines = buf.split('\n');
          buf = lines.pop() ?? '';
          for (const line of lines) {
            const ev = parseAgyEventLine(line);
            if (!ev) continue;
            if (ev.sessionId) opts.store.setAgentSession(req.thread, 'antigravity', ev.sessionId);
            if (ev.activity) req.onActivity?.(ev.activity);
            if (ev.text) finalText = ev.delta ? finalText + ev.text : ev.text;
            recordUsage(ev);
            if (ev.error) streamError = ev.error;
          }
        });

        child.stderr.setEncoding('utf8');
        child.stderr.on('data', (chunk: string) => {
          stderr += chunk;
        });

        child.once('error', (err) => {
          abortController.signal.removeEventListener('abort', onAbort);
          reject(err);
        });

        child.once('close', (code) => {
          abortController.signal.removeEventListener('abort', onAbort);
          if (buf.trim()) {
            const ev = parseAgyEventLine(buf);
            if (ev?.sessionId) opts.store.setAgentSession(req.thread, 'antigravity', ev.sessionId);
            if (ev?.text) finalText = ev.text;
            if (ev) recordUsage(ev);
            if (ev?.error) streamError = ev.error;
          }
          const usage = resolveUsage();
          if (abortController.signal.aborted) {
            resolve({ text: '', ...usage });
            return;
          }
          if (streamError) {
            reject(new Error(streamError));
            return;
          }
          if (code !== 0 && !finalText) {
            reject(new Error(stderr.trim() || `Antigravity exited with code ${code ?? 'unknown'}.`));
            return;
          }
          const createdNow =
            Object.keys(opts.store.read().changes).some((id) => !beforeChangeIds.has(id)) ||
            Object.keys(opts.store.read().messages).some((id) => !beforeMessageIds.has(id));
          if (!finalText.trim() && !createdNow) {
            reject(new Error(stderr.trim() || "Antigravity didn't return a reply. Press Retry to try again."));
            return;
          }
          resolve({ text: finalText, ...usage });
        });
      });

    const resumeSessionId = opts.store.getAgentSession(req.thread, 'antigravity');
    let runResult: { text: string; inputTokens: number; outputTokens: number; cachedInputTokens: number };
    try {
      try {
        runResult = await execute(resumeSessionId);
      } catch (err) {
        if (resumeSessionId && !abortController.signal.aborted) {
          opts.store.clearAgentSession(req.thread);
          runResult = await execute(undefined);
        } else {
          throw err;
        }
      }
    } catch (err) {
      if (abortController.signal.aborted) {
        const createdBeforeAbort = Object.keys(opts.store.read().changes).filter((id) => !beforeChangeIds.has(id));
        return { text: createdBeforeAbort.length ? 'Stopped.' : '', changeIds: createdBeforeAbort };
      }
      throw new Error(translateAgyError(err), { cause: err });
    } finally {
      if (running.get(req.thread) === abortController) {
        running.delete(req.thread);
      }
    }

    const afterChangeIds = Object.keys(opts.store.read().changes).filter((id) => !beforeChangeIds.has(id));
    const postedCard = Object.keys(opts.store.read().messages).some((id) => !beforeMessageIds.has(id));
    if (abortController.signal.aborted) {
      return { text: afterChangeIds.length ? 'Stopped.' : '', changeIds: afterChangeIds };
    }
    return {
      text: runResult.text.trim() || (afterChangeIds.length ? 'Done.' : postedCard ? '' : 'No reply received.'),
      changeIds: afterChangeIds,
      usage: {
        inputTokens: runResult.inputTokens,
        outputTokens: runResult.outputTokens,
        ...(runResult.cachedInputTokens > 0 ? { cachedInputTokens: runResult.cachedInputTokens } : {}),
        provider: 'antigravity',
        mode: req.mode,
      },
    };
  }

  function stop(thread: string) {
    const ac = running.get(thread);
    if (ac) {
      ac.abort();
      running.delete(thread);
    }
  }

  return { id: 'antigravity', checkStatus, runTurn, stop };
}
