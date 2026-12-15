import { afterEach, describe, expect, it } from 'vitest';
import { AGENT_TOOLS } from '../../../src/domain/workspace';
import { createSqliteStore, type SqliteStore } from '../db/sqliteStore';
import { createCdeService, type CdeService } from '../service';
import { activityForTool } from './activity';
import {
  buildClaudeEnv,
  buildClaudeQueryOptions,
  CLAUDE_ALLOWED_TOOLS,
  CLAUDE_DISALLOWED_TOOLS,
  translateClaudeError,
} from './claudeProvider';
import { buildSystemPrompt } from './context';
import type { AgentProvider } from './provider';

const stores: SqliteStore[] = [];
const services: CdeService[] = [];

afterEach(() => {
  while (services.length > 0) services.pop()?.close();
  while (stores.length > 0) stores.pop()?.close();
});

describe('P3.3 AgentProvider and ClaudeProvider', () => {
  it('persists per-thread session IDs in SQLite and clears them on reset', () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);

    expect(store.getAgentSession('board', 'claude')).toBeUndefined();
    store.setAgentSession('board', 'claude', 'sess-board-1');
    store.setAgentSession('piece:p1', 'claude', 'sess-piece-1');

    expect(store.getAgentSession('board', 'claude')).toBe('sess-board-1');
    expect(store.getAgentSession('piece:p1', 'claude')).toBe('sess-piece-1');
    // Different provider does not collide with claude's session
    expect(store.getAgentSession('board', 'codex')).toBeUndefined();

    store.reset('empty');
    expect(store.getAgentSession('board', 'claude')).toBeUndefined();
  });

  it('enforces strict creator tool guardrails and wires cde-mcp cleanly', () => {
    for (const tool of AGENT_TOOLS) {
      if (tool === 'make_pieces') {
        // Product rule 4: Claude cannot auto-approve make_pieces directly.
        expect(CLAUDE_ALLOWED_TOOLS).not.toContain('mcp__cde__make_pieces');
        expect(CLAUDE_DISALLOWED_TOOLS).toContain('mcp__cde__make_pieces');
      } else {
        expect(CLAUDE_ALLOWED_TOOLS).toContain(`mcp__cde__${tool}`);
      }
    }
    expect(CLAUDE_ALLOWED_TOOLS).toContain('WebSearch');
    expect(CLAUDE_ALLOWED_TOOLS).toContain('WebFetch');
    expect(CLAUDE_DISALLOWED_TOOLS).toEqual(expect.arrayContaining(['Bash', 'Edit', 'Write', 'Read', 'Glob', 'Grep']));

    const opts = buildClaudeQueryOptions({
      thread: 'board',
      mode: 'plan',
      systemPrompt: 'Hello',
      workspaceDir: '/tmp/cde-agent-workspace',
      apiInfoPath: '/tmp/api.json',
      mcpScriptPath: '/app/out/main/mcp.mjs',
      resumeSessionId: 'sess-123',
      claudePath: '/opt/homebrew/bin/claude',
      abortController: new AbortController(),
    });

    expect(opts.cwd).toBe('/tmp/cde-agent-workspace');
    expect(opts.settingSources).toEqual([]);
    expect(opts.resume).toBe('sess-123');
    expect(opts.pathToClaudeCodeExecutable).toBe('/opt/homebrew/bin/claude');
    expect(opts.permissionMode).toBe('dontAsk');
    expect(opts.allowedTools).toEqual(CLAUDE_ALLOWED_TOOLS);
    expect(opts.disallowedTools).toEqual(CLAUDE_DISALLOWED_TOOLS);
    const cdeMcp = opts.mcpServers?.['cde'] as { command: string; args: string[]; env: Record<string, string> };
    expect(cdeMcp.command).toBe(process.execPath);
    expect(cdeMcp.args).toEqual(['/app/out/main/mcp.mjs']);
    expect(cdeMcp.env['ELECTRON_RUN_AS_NODE']).toBe('1');
    expect(cdeMcp.env['CDE_API_INFO']).toBe('/tmp/api.json');
    expect(cdeMcp.env['CDE_THREAD']).toBe('board');

    expect(activityForTool('mcp__cde__reschedule')).toEqual({ phase: 'tool', label: 'Moving a post…' });
    expect(activityForTool('WebSearch')).toEqual({ phase: 'tool', label: 'Searching the web…' });
  });

  it('strips ANTHROPIC_API_KEY in plan mode and keeps it in api-key mode', () => {
    const base = { PATH: '/usr/bin', ANTHROPIC_API_KEY: 'sk-ant-test' };
    const planEnv = buildClaudeEnv('plan', base);
    expect(planEnv['ANTHROPIC_API_KEY']).toBeUndefined();

    const keyEnv = buildClaudeEnv('api-key', base);
    expect(keyEnv['ANTHROPIC_API_KEY']).toBe('sk-ant-test');
  });

  it('builds grounded system context for piece and board threads', () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const db = store.read();
    const piece = Object.values(db.pieces)[0];
    expect(piece).toBeDefined();
    if (!piece) return;
    const out = Object.values(db.outputs).find((o) => o.pieceId === piece.id);
    if (out) {
      store.write((tx) => tx.update('outputs', out.id, { caption: 'My real desk tour caption', userEdited: ['caption'] }));
    }

    const prompt = buildSystemPrompt(store.read(), '2026-12-12', `piece:${piece.id}`);
    expect(prompt).toContain("Today's date is 2026-12-12");
    expect(prompt).toContain(piece.title);
    expect(prompt).toContain('propose_plan');
    if (out) {
      expect(prompt).toContain('My real desk tour caption');
      expect(prompt).toContain('userEdited: caption');
    }
  });

  it('translates CLI errors into plain creator-facing copy', () => {
    expect(translateClaudeError(new Error('spawn ENOENT'), 'plan')).toContain('not installed');
    expect(translateClaudeError(new Error('401 Unauthorized'), 'plan')).toContain('signed out');
    expect(translateClaudeError(new Error('401 Unauthorized'), 'api-key')).toContain('ANTHROPIC_API_KEY');
    expect(translateClaudeError(new Error('429 rate limit'), 'plan')).toContain('rate-limited');
  });

  it('routes sendMessage and stopAgent through an attached AgentProvider', async () => {
    let stoppedThread = '';
    const stubProvider: AgentProvider = {
      id: 'claude',
      checkStatus: async (mode) => ({ provider: 'claude', installed: true, signedIn: true, mode, detail: 'Ready' }),
      runTurn: async ({ prompt }) => ({ text: `Real reply to: ${prompt}`, changeIds: [] }),
      stop: (thread) => {
        stoppedThread = thread;
      },
    };

    const service = createCdeService({ dbPath: ':memory:', initial: 'seed', agentProvider: stubProvider });
    services.push(service);

    const status = await service.api.getAgentStatus();
    expect(status.provider).toBe('claude');
    expect(status.signedIn).toBe(true);

    await service.api.sendMessage('board', 'Move Tuesday post');
    for (let i = 0; i < 20; i++) {
      const thread = await service.api.getThread('board');
      if (thread.some((m) => m.text === 'Real reply to: Move Tuesday post')) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    const thread = await service.api.getThread('board');
    expect(thread.some((m) => m.text === 'Real reply to: Move Tuesday post')).toBe(true);

    await service.api.stopAgent('board');
    expect(stoppedThread).toBe('board');
  });

  it('switches between plan and api-key mode and reports accurate status', async () => {
    const stubProvider: AgentProvider = {
      id: 'claude',
      checkStatus: async (mode) => ({
        provider: 'claude',
        installed: true,
        signedIn: mode === 'plan' ? true : Boolean(process.env['ANTHROPIC_API_KEY']),
        mode,
        detail: mode === 'api-key' ? 'API key mode' : 'Claude plan mode',
      }),
      runTurn: async () => ({ text: 'ok', changeIds: [] }),
      stop: () => {},
    };

    const service = createCdeService({ dbPath: ':memory:', initial: 'seed', agentProvider: stubProvider });
    services.push(service);

    const s1 = await service.api.getAgentStatus();
    expect(s1.mode).toBe('plan');
    expect(s1.detail).toBe('Claude plan mode');

    const prev = service.store.read().settings.agent;
    await service.api.updateSettings({ agent: { ...prev, mode: 'api-key' } });
    const s2 = await service.api.getAgentStatus();
    expect(s2.mode).toBe('api-key');
    expect(s2.detail).toBe('API key mode');
  });
});
