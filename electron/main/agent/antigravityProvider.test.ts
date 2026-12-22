import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildAgyArgs, buildAgyEnv, parseAgyEventLine, translateAgyError, writeAgyMcpPlugin } from './antigravityProvider';

describe('P3b.3 Google AntigravityProvider', () => {
  it('builds sandboxed agy args and writes a workspace-scoped cde-mcp plugin', () => {
    const args = buildAgyArgs({
      prompt: 'Propose my week',
      resumeSessionId: 'conv-42',
    });

    expect(args).toContain('-p');
    expect(args).toContain('Propose my week');
    expect(args).toContain('--output-format');
    expect(args).toContain('stream-json');
    expect(args).toContain('--sandbox');
    expect(args).toContain('--mode');
    expect(args).toContain('auto');
    expect(args).toContain('--dangerously-skip-permissions');
    expect(args).toContain('--disable-slash-commands');
    expect(args).toContain('--resume');
    expect(args).toContain('conv-42');
    expect(args).not.toContain('--settings');

    const dir = mkdtempSync(join(tmpdir(), 'cde-agy-test-'));
    try {
      writeAgyMcpPlugin(dir, {
        apiInfoPath: '/tmp/api.json',
        mcpScriptPath: '/app/out/main/mcp.mjs',
      });
      const manifest = JSON.parse(readFileSync(join(dir, '.agents/plugins/cde/plugin.json'), 'utf8')) as { name: string };
      expect(manifest.name).toBe('cde');
      const mcp = JSON.parse(readFileSync(join(dir, '.agents/plugins/cde/mcp_config.json'), 'utf8')) as {
        mcpServers: { cde: { command: string; args: string[]; env: Record<string, string> } };
      };
      expect(mcp.mcpServers.cde.command).toBe(process.execPath);
      expect(mcp.mcpServers.cde.args).toEqual(['/app/out/main/mcp.mjs']);
      expect(mcp.mcpServers.cde.env['ELECTRON_RUN_AS_NODE']).toBe('1');
      // Every thread shares this file, so the thread comes from the environment instead.
      expect(mcp.mcpServers.cde.env).not.toHaveProperty('CDE_THREAD');
      expect(buildAgyEnv({}, 'ideas')['CDE_THREAD']).toBe('ideas');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('parses agy stream-json events into conversation IDs, activities, and replies', () => {
    expect(parseAgyEventLine('{"event":"init","conversation_id":"conv-99","init":{"tools":[]}}')).toEqual({
      sessionId: 'conv-99',
    });
    expect(
      parseAgyEventLine(
        '{"event":"step_update","step_update":{"conversation_id":"conv-99","step_type":"agent_response","text_delta":"Hello "}}',
      ),
    ).toEqual({
      sessionId: 'conv-99',
      text: 'Hello ',
      delta: true,
      activity: { phase: 'writing', label: 'Writing a reply…' },
    });
    expect(
      parseAgyEventLine(
        '{"event":"result","result":{"conversation_id":"conv-99","status":"SUCCESS","response":"Hello world\\n"}}',
      ),
    ).toEqual({
      sessionId: 'conv-99',
      text: 'Hello world',
      activity: { phase: 'writing', label: 'Writing a reply…' },
    });
    expect(parseAgyEventLine('{"type":"tool_use","name":"mcp__cde__save_draft"}')).toEqual({
      activity: { phase: 'tool', label: 'Drafting the post…' },
    });
    expect(parseAgyEventLine('{"type":"message","role":"user","content":"Should be ignored"}')).toBeNull();
    expect(parseAgyEventLine('{"type":"error","message":"401 unauthorized"}')).toEqual({
      error: '401 unauthorized',
    });
  });

  it('extracts per-step and result usage including agy cache_read_tokens', () => {
    expect(
      parseAgyEventLine(
        '{"event":"step_update","step_update":{"conversation_id":"conv-99","state":"DONE","step_type":"agent_response","text_delta":"\\n","usage":{"input_tokens":2407,"output_tokens":3,"cache_read_tokens":18681}}}',
      ),
    ).toEqual({
      sessionId: 'conv-99',
      text: '\n',
      delta: true,
      activity: { phase: 'writing', label: 'Writing a reply…' },
      usage: { inputTokens: 21088, outputTokens: 3, cachedInputTokens: 18681 },
      usageScope: 'step',
    });

    expect(
      parseAgyEventLine(
        '{"event":"result","result":{"conversation_id":"conv-99","status":"SUCCESS","response":"Done","usage":{"input_tokens":23284,"output_tokens":5,"cache_read_tokens":18681}}}',
      ),
    ).toEqual({
      sessionId: 'conv-99',
      text: 'Done',
      activity: { phase: 'writing', label: 'Writing a reply…' },
      usage: { inputTokens: 41965, outputTokens: 5, cachedInputTokens: 18681 },
      usageScope: 'result',
    });
  });

  it('translates Antigravity errors into plain creator-facing English', () => {
    expect(translateAgyError(new Error('ENOENT'))).toContain('not installed');
    expect(translateAgyError(new Error('401 unauthorized'))).toContain('agy login');
    expect(translateAgyError(new Error('429 rate limit'))).toContain('rate-limited');
  });
});
