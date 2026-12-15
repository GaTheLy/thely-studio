import { query, type Options } from '@anthropic-ai/claude-agent-sdk';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { AgentStatus } from '../../../src/api/types';
import { AGENT_TOOLS } from '../../../src/domain/workspace';
import { serviceToday } from '../clock';
import type { SqliteStore } from '../db/sqliteStore';
import { buildSystemPrompt } from './context';
import type { AgentMode, AgentProvider, AgentTurnRequest, AgentTurnResult } from './provider';

export const CLAUDE_ALLOWED_TOOLS: string[] = [
  ...AGENT_TOOLS.map((t) => `mcp__cde__${t}`),
  'WebSearch',
  'WebFetch',
];

export const CLAUDE_DISALLOWED_TOOLS: string[] = [
  'Bash',
  'Edit',
  'Write',
  'NotebookEdit',
  'Read',
  'Glob',
  'Grep',
];

/**
 * Resolves the `claude` CLI binary even when CDE is launched from Finder
 * (where macOS GUI apps don't inherit Homebrew/nvm/local PATH entries).
 */
export function findClaudeExecutable(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const pathDirs = (env['PATH'] ?? '').split(':').filter(Boolean);
  const home = homedir();
  const candidates = [
    ...pathDirs.map((d) => join(d, 'claude')),
    join(home, '.local', 'bin', 'claude'),
    '/opt/homebrew/bin/claude',
    '/usr/local/bin/claude',
    join(home, '.npm-global', 'bin', 'claude'),
    join(home, '.claude', 'local', 'claude'),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return undefined;
}

export function hasClaudePlanCredentials(home: string = homedir()): boolean {
  return (
    existsSync(join(home, '.claude', '.credentials.json')) ||
    existsSync(join(home, '.claude.json'))
  );
}

export function buildClaudeEnv(mode: AgentMode, baseEnv: NodeJS.ProcessEnv = process.env): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...baseEnv };
  // Ensure common macOS user binary dirs are on PATH for child processes
  const home = homedir();
  const extra = [join(home, '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin'];
  const current = (env['PATH'] ?? '').split(':').filter(Boolean);
  env['PATH'] = [...new Set([...current, ...extra])].join(':');

  if (mode === 'plan') {
    // In "Your Claude plan" mode, omit ANTHROPIC_API_KEY so Claude Code uses the user's Claude subscription.
    delete env['ANTHROPIC_API_KEY'];
  }
  return env;
}

export interface BuildQueryParams {
  thread: string;
  mode: AgentMode;
  systemPrompt: string;
  apiInfoPath: string;
  mcpScriptPath: string;
  resumeSessionId?: string;
  claudePath?: string;
  abortController: AbortController;
}

/** Pure builder for Claude Agent SDK options (unit-tested for guardrails, MCP wiring, and auth mode). */
export function buildClaudeQueryOptions(params: BuildQueryParams): Options {
  const env = buildClaudeEnv(params.mode);
  return {
    abortController: params.abortController,
    ...(params.claudePath ? { pathToClaudeCodeExecutable: params.claudePath } : {}),
    ...(params.resumeSessionId ? { resume: params.resumeSessionId } : {}),
    systemPrompt: params.systemPrompt,
    allowedTools: CLAUDE_ALLOWED_TOOLS,
    disallowedTools: CLAUDE_DISALLOWED_TOOLS,
    permissionMode: 'dontAsk',
    env,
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
  };
}

export function translateClaudeError(err: unknown, mode: AgentMode): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/abort/i.test(raw)) return 'Stopped.';
  if (/ENOENT|not found|executable/i.test(raw)) {
    return 'Claude Code is not installed on this Mac yet. Install it from claude.ai/code, then try again.';
  }
  if (/401|auth|login|credential|api key/i.test(raw)) {
    return mode === 'api-key'
      ? 'No valid ANTHROPIC_API_KEY found in your environment. Set it in your shell or switch to your Claude plan in Setup.'
      : 'Claude Code is signed out. Open Terminal, run `claude` to sign in, then try again.';
  }
  if (/429|rate limit|overloaded/i.test(raw)) {
    return 'Claude is temporarily busy or rate-limited. Wait a moment and try again.';
  }
  return raw || "Couldn't reach Claude Code. Check Workspace > Setup.";
}

export interface ClaudeProviderOptions {
  store: SqliteStore;
  apiInfoPath: string;
  mcpScriptPath: string;
}

/**
 * Claude Code provider using @anthropic-ai/claude-agent-sdk (T3 Code pattern).
 * Supports per-thread session resume, strict MCP-only write guardrails,
 * and both "Your Claude plan" and "API key" modes.
 */
export function createClaudeProvider(opts: ClaudeProviderOptions): AgentProvider {
  const running = new Map<string, AbortController>();

  async function checkStatus(mode: AgentMode): Promise<AgentStatus> {
    const claudePath = findClaudeExecutable();
    if (!claudePath) {
      return {
        provider: 'claude',
        installed: false,
        signedIn: false,
        mode,
        detail: 'Claude Code CLI not found on this Mac. Install it, then check again.',
      };
    }
    if (mode === 'api-key') {
      const hasKey = Boolean(process.env['ANTHROPIC_API_KEY']?.trim());
      return {
        provider: 'claude',
        installed: true,
        signedIn: hasKey,
        mode,
        executablePath: claudePath,
        detail: hasKey
          ? 'Using ANTHROPIC_API_KEY from your environment. CDE never stores your key.'
          : 'No ANTHROPIC_API_KEY found in your environment. Set it in your shell or switch to your Claude plan.',
      };
    }
    const signedIn = hasClaudePlanCredentials();
    return {
      provider: 'claude',
      installed: true,
      signedIn,
      mode,
      executablePath: claudePath,
      detail: signedIn
        ? 'You signed in through Claude Code itself. CDE never sees your login.'
        : 'Signed out. Open Terminal, run `claude` to sign in, then press Check sign-in.',
    };
  }

  async function runTurn(req: AgentTurnRequest): Promise<AgentTurnResult> {
    const claudePath = findClaudeExecutable();
    if (!claudePath) {
      throw new Error(translateClaudeError(new Error('ENOENT'), req.mode));
    }
    if (req.mode === 'api-key' && !process.env['ANTHROPIC_API_KEY']?.trim()) {
      throw new Error(translateClaudeError(new Error('Missing API key'), req.mode));
    }

    const abortController = new AbortController();
    running.set(req.thread, abortController);

    const beforeChangeIds = new Set(Object.keys(opts.store.read().changes));
    const resumeSessionId = opts.store.getAgentSession(req.thread, 'claude');
    const systemPrompt = buildSystemPrompt(opts.store.read(), serviceToday(opts.store), req.thread);

    const options = buildClaudeQueryOptions({
      thread: req.thread,
      mode: req.mode,
      systemPrompt,
      apiInfoPath: opts.apiInfoPath,
      mcpScriptPath: opts.mcpScriptPath,
      resumeSessionId,
      claudePath,
      abortController,
    });

    let finalText = '';
    try {
      const stream = query({ prompt: req.prompt, options });
      for await (const msg of stream) {
        if ('session_id' in msg && typeof msg.session_id === 'string' && msg.session_id) {
          opts.store.setAgentSession(req.thread, 'claude', msg.session_id);
        }
        if (msg.type === 'result' && 'result' in msg && typeof msg.result === 'string') {
          finalText = msg.result.trim();
        } else if (msg.type === 'assistant' && 'message' in msg) {
          const content = (msg.message as { content?: unknown[] })?.content;
          if (Array.isArray(content)) {
            const parts = content
              .filter((b): b is { type: 'text'; text: string } => !!b && typeof b === 'object' && (b as { type?: unknown }).type === 'text' && typeof (b as { text?: unknown }).text === 'string')
              .map((b) => b.text);
            if (parts.length) finalText = parts.join('\n').trim();
          }
        }
      }
    } catch (err) {
      if (abortController.signal.aborted) {
        return { text: '', changeIds: [] };
      }
      throw new Error(translateClaudeError(err, req.mode), { cause: err });
    } finally {
      if (running.get(req.thread) === abortController) {
        running.delete(req.thread);
      }
    }

    const afterChangeIds = Object.keys(opts.store.read().changes).filter((id) => !beforeChangeIds.has(id));
    return {
      text: finalText || (afterChangeIds.length ? 'Done.' : 'No reply received.'),
      changeIds: afterChangeIds,
    };
  }

  function stop(thread: string) {
    const ac = running.get(thread);
    if (ac) {
      ac.abort();
      running.delete(thread);
    }
  }

  return { id: 'claude', checkStatus, runTurn, stop };
}
