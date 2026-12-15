import { describe, expect, it } from 'vitest';
import { buildAgyArgs, parseAgyEventLine, translateAgyError } from './antigravityProvider';

describe('P3b.3 Google AntigravityProvider', () => {
  it('builds sandboxed agy args with ephemeral session-only cde-mcp settings', () => {
    const args = buildAgyArgs({
      thread: 'ideas',
      prompt: 'Propose my week',
      apiInfoPath: '/tmp/api.json',
      mcpScriptPath: '/app/out/main/mcp.mjs',
      resumeSessionId: 'conv-42',
    });

    expect(args).toContain('-p');
    expect(args).toContain('Propose my week');
    expect(args).toContain('--output-format');
    expect(args).toContain('stream-json');
    expect(args).toContain('--sandbox');
    expect(args).toContain('--disable-slash-commands');
    expect(args).toContain('--resume');
    expect(args).toContain('conv-42');

    const settingsIdx = args.indexOf('--settings');
    expect(settingsIdx).toBeGreaterThan(-1);
    const settings = JSON.parse(args[settingsIdx + 1] ?? '{}') as {
      mcpServers: { cde: { command: string; args: string[]; env: Record<string, string> } };
    };
    expect(settings.mcpServers.cde.command).toBe(process.execPath);
    expect(settings.mcpServers.cde.args).toEqual(['/app/out/main/mcp.mjs']);
    expect(settings.mcpServers.cde.env['ELECTRON_RUN_AS_NODE']).toBe('1');
    expect(settings.mcpServers.cde.env['CDE_THREAD']).toBe('ideas');
  });

  it('parses agy stream-json events into conversation IDs, activities, and replies', () => {
    expect(parseAgyEventLine('{"type":"init","conversation_id":"conv-1"}')).toEqual({ sessionId: 'conv-1' });
    expect(parseAgyEventLine('{"type":"tool_use","name":"mcp__cde__save_draft"}')).toEqual({
      activity: { phase: 'tool', label: 'Drafting the post…' },
    });
    expect(parseAgyEventLine('{"type":"result","result":"Suggested a new caption."}')).toEqual({
      text: 'Suggested a new caption.',
      activity: { phase: 'writing', label: 'Writing a reply…' },
    });
    expect(parseAgyEventLine('{"type":"message","role":"user","content":"Should be ignored"}')).toBeNull();
    expect(parseAgyEventLine('{"type":"message","role":"assistant","content":"Hello ","delta":true}')).toEqual({
      text: 'Hello ',
      delta: true,
      activity: { phase: 'writing', label: 'Writing a reply…' },
    });
    expect(parseAgyEventLine('{"type":"error","message":"401 unauthorized"}')).toEqual({
      error: '401 unauthorized',
    });
  });

  it('translates Antigravity errors into plain creator-facing English', () => {
    expect(translateAgyError(new Error('ENOENT'))).toContain('not installed');
    expect(translateAgyError(new Error('401 unauthorized'))).toContain('agy login');
    expect(translateAgyError(new Error('429 rate limit'))).toContain('rate-limited');
  });
});
