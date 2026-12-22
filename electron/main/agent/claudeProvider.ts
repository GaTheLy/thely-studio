import { query, type Options, type SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { AgentStatus } from '../../../src/api/types';
import { AGENT_TOOLS } from '../../../src/domain/workspace';
import { serviceToday } from '../clock';
import type { SqliteStore } from '../db/sqliteStore';
import { findCliExecutable, needsWindowsShell, withExtraPath } from '../platform';
import { activityForTool } from './activity';
import { buildSystemPrompt } from './context';
import { loadTurnImage, type TurnImage } from './image';
import { cacheClaudeCliModels } from './models';
import type { AgentMode, AgentProvider, AgentTurnRequest, AgentTurnResult } from './provider';

export const CLAUDE_ALLOWED_TOOLS: string[] = [
  // Product rule 4: make_pieces is NEVER auto-approved for autonomous calls; users approve via Proposal card.
  ...AGENT_TOOLS.filter((t) => t !== 'make_pieces').map((t) => `mcp__cde__${t}`),
  'WebSearch',
  'WebFetch',
];

export const CLAUDE_DISALLOWED_TOOLS: string[] = [
  'mcp__cde__make_pieces',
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
  return findCliExecutable('claude', {
    env,
    extraDirs: [join(homedir(), '.claude', 'local')],
  });
}

const execFileAsync = promisify(execFile);

export function hasClaudePlanCredentials(home: string = homedir()): boolean {
  return (
    existsSync(join(home, '.claude', '.credentials.json')) ||
    existsSync(join(home, '.claude.json'))
  );
}

/** Runs official `claude auth status` to verify live CLI login state (avoids stale ~/.claude.json false positives). */
async function checkClaudeCliLoggedIn(claudePath: string): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync(claudePath, ['auth', 'status'], {
      env: buildClaudeEnv('plan') as NodeJS.ProcessEnv,
      timeout: 4_000,
      shell: needsWindowsShell(claudePath),
    });
    const match = /"loggedIn"\s*:\s*(true|false)/i.exec(stdout);
    if (match?.[1]) return match[1].toLowerCase() === 'true';
    return false;
  } catch (err) {
    const stdout = (err as { stdout?: unknown })?.stdout;
    if (typeof stdout === 'string') {
      const match = /"loggedIn"\s*:\s*(true|false)/i.exec(stdout);
      if (match?.[1]) return match[1].toLowerCase() === 'true';
    }
    return false;
  }
}

export function buildClaudeEnv(mode: AgentMode, baseEnv: NodeJS.ProcessEnv = process.env): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...withExtraPath(baseEnv) };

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
  workspaceDir: string;
  apiInfoPath: string;
  mcpScriptPath: string;
  resumeSessionId?: string;
  claudePath?: string;
  model?: string;
  abortController: AbortController;
}

/** Pure builder for Claude Agent SDK options (unit-tested for guardrails, cwd isolation, MCP wiring, and auth mode). */
export function buildClaudeQueryOptions(params: BuildQueryParams): Options {
  const env = buildClaudeEnv(params.mode);
  return {
    cwd: params.workspaceDir,
    settingSources: [],
    abortController: params.abortController,
    ...(params.claudePath ? { pathToClaudeCodeExecutable: params.claudePath } : {}),
    ...(params.resumeSessionId ? { resume: params.resumeSessionId } : {}),
    ...(params.model && params.model !== 'default' ? { model: params.model } : {}),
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
  return raw || "Couldn't reach Claude Code. Check Settings > Setup.";
}

/** Claude Code can't open files here (its Read tool is off), so a picture travels inside the message. */
export function claudePrompt(prompt: string, image?: TurnImage): string | AsyncIterable<SDKUserMessage> {
  if (!image) return prompt;
  return (async function* () {
    yield {
      type: 'user' as const,
      parent_tool_use_id: null,
      message: {
        role: 'user' as const,
        content: [
          { type: 'image' as const, source: { type: 'base64' as const, media_type: image.mediaType, data: image.base64 } },
          { type: 'text' as const, text: prompt },
        ],
      },
    };
  })();
}

export interface ClaudeProviderOptions {
  store: SqliteStore;
  workspaceDir: string;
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
          ? 'Using ANTHROPIC_API_KEY from your environment. TheLy never stores your key.'
          : 'No ANTHROPIC_API_KEY found in your environment. Set it in your shell or switch to your Claude plan.',
      };
    }
    const signedIn = await checkClaudeCliLoggedIn(claudePath);
    return {
      provider: 'claude',
      installed: true,
      signedIn,
      mode,
      executablePath: claudePath,
      detail: signedIn
        ? 'You signed in through Claude Code itself. TheLy never sees your login.'
        : 'Signed out. Open Terminal, run `claude` to sign in, then press Recheck.',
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

    const image = req.image ? loadTurnImage(opts.workspaceDir, req.image) : undefined;

    // Abort any earlier in-flight turn in the same thread so turns never race.
    const prev = running.get(req.thread);
    if (prev) prev.abort();

    const abortController = new AbortController();
    running.set(req.thread, abortController);

    mkdirSync(opts.workspaceDir, { recursive: true });
    req.onActivity?.({ phase: 'thinking', label: 'Thinking…' });

    const beforeChangeIds = new Set(Object.keys(opts.store.read().changes));
    const systemPrompt = buildSystemPrompt(opts.store.read(), serviceToday(opts.store), req.thread);

    const execute = async (resumeSessionId: string | undefined): Promise<{ text: string; inputTokens: number; outputTokens: number; cachedInputTokens: number }> => {
      const options = buildClaudeQueryOptions({
        thread: req.thread,
        mode: req.mode,
        systemPrompt,
        workspaceDir: opts.workspaceDir,
        apiInfoPath: opts.apiInfoPath,
        mcpScriptPath: opts.mcpScriptPath,
        resumeSessionId,
        claudePath,
        model: req.model,
        abortController,
      });

      let text = '';
      let inputTokens = 0;
      let outputTokens = 0;
      let cachedInputTokens = 0;
      const stream = query({ prompt: claudePrompt(req.prompt, image), options });
      if (req.mode === 'plan') {
        void stream.supportedModels().then(cacheClaudeCliModels).catch(() => {});
      }
      for await (const msg of stream) {
        if ('session_id' in msg && typeof msg.session_id === 'string' && msg.session_id) {
          opts.store.setAgentSession(req.thread, 'claude', msg.session_id);
        }
        if (msg.type === 'result') {
          if ('usage' in msg && msg.usage && typeof msg.usage === 'object') {
            const u = msg.usage as {
              input_tokens?: unknown;
              output_tokens?: unknown;
              cache_read_input_tokens?: unknown;
              cache_creation_input_tokens?: unknown;
            };
            const baseIn = typeof u.input_tokens === 'number' ? u.input_tokens : 0;
            const cacheRead = typeof u.cache_read_input_tokens === 'number' ? u.cache_read_input_tokens : 0;
            const cacheCreate = typeof u.cache_creation_input_tokens === 'number' ? u.cache_creation_input_tokens : 0;
            const out = typeof u.output_tokens === 'number' ? u.output_tokens : 0;
            inputTokens = Math.max(inputTokens, baseIn + cacheRead + cacheCreate);
            cachedInputTokens = Math.max(cachedInputTokens, cacheRead);
            outputTokens = Math.max(outputTokens, out);
          }
          if ('is_error' in msg && msg.is_error) {
            const errMsg =
              'errors' in msg && Array.isArray(msg.errors) && msg.errors.length
                ? String(msg.errors[0])
                : 'result' in msg && typeof msg.result === 'string'
                  ? msg.result
                  : 'Claude Code returned an error.';
            throw new Error(errMsg);
          }
          if ('result' in msg && typeof msg.result === 'string') {
            text = msg.result.trim();
          }
        } else if (msg.type === 'assistant' && 'message' in msg) {
          const content = (msg.message as { content?: unknown[] })?.content;
          if (Array.isArray(content)) {
            let sawTool = false;
            let sawThinking = false;
            const parts: string[] = [];
            for (const b of content) {
              if (!b || typeof b !== 'object') continue;
              const block = b as { type?: unknown; name?: unknown; text?: unknown };
              if (block.type === 'tool_use' && typeof block.name === 'string') {
                sawTool = true;
                req.onActivity?.(activityForTool(block.name));
              } else if (block.type === 'thinking') {
                sawThinking = true;
              } else if (block.type === 'text' && typeof block.text === 'string') {
                parts.push(block.text);
              }
            }
            if (parts.length) {
              text = parts.join('\n').trim();
              if (!sawTool) req.onActivity?.({ phase: 'writing', label: 'Writing a reply…' });
            } else if (sawThinking && !sawTool) {
              req.onActivity?.({ phase: 'thinking', label: 'Thinking…' });
            }
          }
        }
      }
      return { text, inputTokens, outputTokens, cachedInputTokens };
    };

    const resumeSessionId = opts.store.getAgentSession(req.thread, 'claude');
    let runResult: { text: string; inputTokens: number; outputTokens: number; cachedInputTokens: number };
    try {
      try {
        runResult = await execute(resumeSessionId);
      } catch (err) {
        // If resuming a stale/invalid session failed, clear it and retry once fresh.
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
      throw new Error(translateClaudeError(err, req.mode), { cause: err });
    } finally {
      if (running.get(req.thread) === abortController) {
        running.delete(req.thread);
      }
    }

    const afterChangeIds = Object.keys(opts.store.read().changes).filter((id) => !beforeChangeIds.has(id));
    return {
      text: runResult.text || (afterChangeIds.length ? 'Done.' : 'No reply received.'),
      changeIds: afterChangeIds,
      usage: {
        inputTokens: runResult.inputTokens,
        outputTokens: runResult.outputTokens,
        ...(runResult.cachedInputTokens > 0 ? { cachedInputTokens: runResult.cachedInputTokens } : {}),
        provider: 'claude',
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

  return { id: 'claude', checkStatus, runTurn, stop };
}
