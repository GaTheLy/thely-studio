import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { AgentActivity, AgentStatus } from '../../../src/api/types';
import { serviceToday } from '../clock';
import type { SqliteStore } from '../db/sqliteStore';
import { activityForTool } from './activity';
import { buildSystemPrompt } from './context';
import type { AgentMode, AgentProvider, AgentTurnRequest, AgentTurnResult } from './provider';

/** Resolves the `codex` CLI binary even when CDE is launched from Finder. */
export function findCodexExecutable(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const pathDirs = (env['PATH'] ?? '').split(':').filter(Boolean);
  const home = homedir();
  const candidates = [
    ...pathDirs.map((d) => join(d, 'codex')),
    join(home, '.local', 'bin', 'codex'),
    '/opt/homebrew/bin/codex',
    '/usr/local/bin/codex',
    join(home, '.npm-global', 'bin', 'codex'),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return undefined;
}

const execFileAsync = promisify(execFile);

export function hasCodexCredentials(home: string = homedir(), env: NodeJS.ProcessEnv = process.env): boolean {
  return (
    Boolean(env['OPENAI_API_KEY']?.trim()) ||
    existsSync(join(home, '.codex', 'auth.json'))
  );
}

/** Runs official `codex login status` to verify live CLI login state. */
async function checkCodexCliLoggedIn(codexPath: string): Promise<boolean> {
  try {
    const { stdout, stderr } = await execFileAsync(codexPath, ['login', 'status'], {
      env: buildCodexEnv(),
      timeout: 4_000,
    });
    const combined = `${stdout}\n${stderr}`;
    if (/not logged in|logged out/i.test(combined)) return false;
    return /logged in/i.test(combined);
  } catch {
    return false;
  }
}

export interface BuildCodexArgsParams {
  thread: string;
  prompt: string;
  apiInfoPath: string;
  mcpScriptPath: string;
  resumeSessionId?: string;
  model?: string;
  effort?: string;
}

export function buildCodexEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const home = homedir();
  const extra = [join(home, '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', join(home, '.npm-global', 'bin')];
  const current = (baseEnv['PATH'] ?? '').split(':').filter(Boolean);
  return { ...baseEnv, PATH: [...new Set([...current, ...extra])].join(':') };
}

/** Pure CLI argument builder for `codex exec --json` (unit-tested for isolation and MCP wiring). */
export function buildCodexArgs(params: BuildCodexArgsParams): string[] {
  const mcpConfig = [
    '-c', 'sandbox_mode="read-only"',
    '-c', `mcp_servers.cde.command=${JSON.stringify(process.execPath)}`,
    '-c', `mcp_servers.cde.args=${JSON.stringify([params.mcpScriptPath])}`,
    '-c', 'mcp_servers.cde.env.ELECTRON_RUN_AS_NODE="1"',
    '-c', `mcp_servers.cde.env.CDE_API_INFO=${JSON.stringify(params.apiInfoPath)}`,
    '-c', `mcp_servers.cde.env.CDE_THREAD=${JSON.stringify(params.thread)}`,
    '-c', 'mcp_servers.cde.env.CDE_SILENT_RECEIPTS="1"',
  ];

  const modelFlags = [
    ...(params.model && params.model !== 'default' ? ['-m', params.model] : []),
    ...(params.effort ? ['-c', `model_reasoning_effort=${JSON.stringify(params.effort)}`] : []),
  ];
  const baseFlags = ['--json', '--skip-git-repo-check', '--ignore-user-config', '--ignore-rules', ...modelFlags, ...mcpConfig];

  if (params.resumeSessionId) {
    return ['exec', 'resume', ...baseFlags, params.resumeSessionId, params.prompt];
  }
  return ['exec', ...baseFlags, params.prompt];
}

export interface ParsedCodexEvent {
  sessionId?: string;
  activity?: AgentActivity;
  text?: string;
  error?: string;
  usage?: { inputTokens: number; outputTokens: number; cachedInputTokens?: number };
}

/** Parses one JSONL line emitted by `codex exec --json`. */
export function parseCodexEventLine(line: string): ParsedCodexEvent | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('{')) return null;
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return null;
  }

  const out: ParsedCodexEvent = {};
  if (obj.type === 'thread.started' && typeof obj.thread_id === 'string') {
    out.sessionId = obj.thread_id;
  } else if (typeof obj.session_id === 'string') {
    out.sessionId = obj.session_id;
  }

  if (obj.type === 'error' && typeof obj.message === 'string') {
    out.error = obj.message;
  } else if (obj.type === 'turn.failed') {
    const err = obj.error as { message?: unknown } | undefined;
    out.error = typeof err?.message === 'string' ? err.message : 'Codex could not finish that turn.';
  }

  const item = obj.item as Record<string, unknown> | undefined;
  if (item && typeof item === 'object') {
    if (item.type === 'mcp_tool_call') {
      const toolName = typeof item.tool === 'string' ? item.tool : typeof item.name === 'string' ? item.name : '';
      if (toolName) out.activity = activityForTool(toolName);
    } else if (item.type === 'web_search') {
      out.activity = { phase: 'tool', label: 'Searching the web…' };
    } else if (item.type === 'reasoning') {
      out.activity = { phase: 'thinking', label: 'Thinking…' };
    } else if (item.type === 'agent_message' && typeof item.text === 'string' && item.text.trim()) {
      out.text = item.text.trim();
      out.activity = { phase: 'writing', label: 'Writing a reply…' };
    }
  }

  if (obj.type === 'turn.completed' && obj.usage && typeof obj.usage === 'object') {
    const u = obj.usage as { input_tokens?: unknown; output_tokens?: unknown; cached_input_tokens?: unknown };
    const cachedTok = typeof u.cached_input_tokens === 'number' ? u.cached_input_tokens : 0;
    const inTok = (typeof u.input_tokens === 'number' ? u.input_tokens : 0) + cachedTok;
    const outTok = typeof u.output_tokens === 'number' ? u.output_tokens : 0;
    out.usage = { inputTokens: inTok, outputTokens: outTok, ...(cachedTok > 0 ? { cachedInputTokens: cachedTok } : {}) };
  }

  return Object.keys(out).length > 0 ? out : null;
}

export function translateCodexError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/abort/i.test(raw)) return 'Stopped.';
  if (/ENOENT|not found/i.test(raw)) {
    return 'OpenAI Codex CLI is not installed on this Mac yet. Install it, then try again.';
  }
  if (/401|auth|login|api key|unauthorized/i.test(raw)) {
    return 'Codex is signed out. Open Terminal, run `codex login` (or set OPENAI_API_KEY), then try again.';
  }
  if (/429|rate limit|quota/i.test(raw)) {
    return 'Codex is temporarily rate-limited. Wait a moment and try again.';
  }
  return raw || "Couldn't reach Codex. Check Workspace > Setup.";
}

export interface CodexProviderOptions {
  store: SqliteStore;
  workspaceDir: string;
  apiInfoPath: string;
  mcpScriptPath: string;
}

/**
 * OpenAI Codex provider (`codex exec --json` / `codex exec resume`),
 * sharing CDE's isolated agent-workspace, cde-mcp tools, receipts, and Undo.
 */
export function createCodexProvider(opts: CodexProviderOptions): AgentProvider {
  const running = new Map<string, AbortController>();

  async function checkStatus(mode: AgentMode): Promise<AgentStatus> {
    const codexPath = findCodexExecutable();
    if (!codexPath) {
      return {
        provider: 'codex',
        installed: false,
        signedIn: false,
        mode,
        detail: 'OpenAI Codex CLI not found on this Mac. Install it, then press Check again.',
      };
    }
    const signedIn = await checkCodexCliLoggedIn(codexPath);
    return {
      provider: 'codex',
      installed: true,
      signedIn,
      mode,
      executablePath: codexPath,
      detail: signedIn
        ? 'You signed in through Codex itself. TheLy never sees your login.'
        : 'Signed out. Open Terminal, run `codex login`, then press Recheck.',
    };
  }

  async function runTurn(req: AgentTurnRequest): Promise<AgentTurnResult> {
    const codexPath = findCodexExecutable();
    if (!codexPath) {
      throw new Error(translateCodexError(new Error('ENOENT')));
    }

    const prev = running.get(req.thread);
    if (prev) prev.abort();

    const abortController = new AbortController();
    running.set(req.thread, abortController);
    mkdirSync(opts.workspaceDir, { recursive: true });
    req.onActivity?.({ phase: 'thinking', label: 'Thinking…' });

    const beforeChangeIds = new Set(Object.keys(opts.store.read().changes));
    const systemPrompt = buildSystemPrompt(opts.store.read(), serviceToday(opts.store), req.thread);
    const fullPrompt = `${systemPrompt}\n\nCreator message:\n${req.prompt}`;

    const execute = (resumeSessionId: string | undefined): Promise<{ text: string; inputTokens: number; outputTokens: number; cachedInputTokens: number }> =>
      new Promise((resolve, reject) => {
        const args = buildCodexArgs({
          thread: req.thread,
          prompt: fullPrompt,
          apiInfoPath: opts.apiInfoPath,
          mcpScriptPath: opts.mcpScriptPath,
          resumeSessionId,
          model: req.model,
          effort: req.effort,
        });

        const child = spawn(codexPath, args, {
          cwd: opts.workspaceDir,
          stdio: ['ignore', 'pipe', 'pipe'],
          env: buildCodexEnv(),
        });

        const onAbort = () => child.kill('SIGTERM');
        abortController.signal.addEventListener('abort', onAbort, { once: true });

        let buf = '';
        let stderr = '';
        let finalText = '';
        let inputTokens = 0;
        let outputTokens = 0;
        let cachedInputTokens = 0;
        let streamError: string | undefined;

        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (chunk: string) => {
          buf += chunk;
          const lines = buf.split('\n');
          buf = lines.pop() ?? '';
          for (const line of lines) {
            const ev = parseCodexEventLine(line);
            if (!ev) continue;
            if (ev.sessionId) opts.store.setAgentSession(req.thread, 'codex', ev.sessionId);
            if (ev.activity) req.onActivity?.(ev.activity);
            if (ev.text) finalText = ev.text;
            if (ev.usage) {
              inputTokens += ev.usage.inputTokens;
              outputTokens += ev.usage.outputTokens;
              cachedInputTokens += ev.usage.cachedInputTokens ?? 0;
            }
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
            const ev = parseCodexEventLine(buf);
            if (ev?.sessionId) opts.store.setAgentSession(req.thread, 'codex', ev.sessionId);
            if (ev?.text) finalText = ev.text;
            if (ev?.usage) {
              inputTokens += ev.usage.inputTokens;
              outputTokens += ev.usage.outputTokens;
              cachedInputTokens += ev.usage.cachedInputTokens ?? 0;
            }
            if (ev?.error) streamError = ev.error;
          }
          if (abortController.signal.aborted) {
            resolve({ text: '', inputTokens, outputTokens, cachedInputTokens });
            return;
          }
          if (streamError) {
            reject(new Error(streamError));
            return;
          }
          if (code !== 0 && !finalText) {
            reject(new Error(stderr.trim() || `Codex exited with code ${code ?? 'unknown'}.`));
            return;
          }
          resolve({ text: finalText, inputTokens, outputTokens, cachedInputTokens });
        });
      });

    const resumeSessionId = opts.store.getAgentSession(req.thread, 'codex');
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
      throw new Error(translateCodexError(err), { cause: err });
    } finally {
      if (running.get(req.thread) === abortController) {
        running.delete(req.thread);
      }
    }

    const afterChangeIds = Object.keys(opts.store.read().changes).filter((id) => !beforeChangeIds.has(id));
    if (abortController.signal.aborted) {
      return { text: afterChangeIds.length ? 'Stopped.' : '', changeIds: afterChangeIds };
    }
    return {
      text: runResult.text || (afterChangeIds.length ? 'Done.' : 'No reply received.'),
      changeIds: afterChangeIds,
      usage: {
        inputTokens: runResult.inputTokens,
        outputTokens: runResult.outputTokens,
        ...(runResult.cachedInputTokens > 0 ? { cachedInputTokens: runResult.cachedInputTokens } : {}),
        provider: 'codex',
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

  return { id: 'codex', checkStatus, runTurn, stop };
}
