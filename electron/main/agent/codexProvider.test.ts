import { describe, expect, it } from 'vitest';
import { buildCodexArgs, parseCodexEventLine, translateCodexError } from './codexProvider';

describe('P3b.2 OpenAI CodexProvider', () => {
  it('builds isolated read-only exec args with inline cde-mcp config', () => {
    const fresh = buildCodexArgs({
      thread: 'board',
      prompt: 'Move Tuesday post',
      apiInfoPath: '/tmp/api.json',
      mcpScriptPath: '/app/out/main/mcp.mjs',
    });

    expect(fresh[0]).toBe('exec');
    expect(fresh).toContain('--json');
    expect(fresh).toContain('--skip-git-repo-check');
    expect(fresh).toContain('--ignore-user-config');
    expect(fresh).toContain('--ignore-rules');
    expect(fresh).toContain('sandbox_mode="read-only"');
    expect(fresh).toContain('mcp_servers.cde.env.ELECTRON_RUN_AS_NODE="1"');
    expect(fresh.at(-1)).toBe('Move Tuesday post');

    const resumed = buildCodexArgs({
      thread: 'board',
      prompt: 'Thanks',
      apiInfoPath: '/tmp/api.json',
      mcpScriptPath: '/app/out/main/mcp.mjs',
      resumeSessionId: 'thread-abc',
    });
    expect(resumed.slice(0, 2)).toEqual(['exec', 'resume']);
    expect(resumed.slice(-2)).toEqual(['thread-abc', 'Thanks']);
  });

  it('parses Codex JSONL stream events into session IDs, live activities, and replies', () => {
    expect(parseCodexEventLine('{"type":"thread.started","thread_id":"th-1"}')).toEqual({ sessionId: 'th-1' });
    expect(parseCodexEventLine('{"type":"item.started","item":{"type":"mcp_tool_call","tool":"reschedule"}}')).toEqual({
      activity: { phase: 'tool', label: 'Moving a post…' },
    });
    expect(parseCodexEventLine('{"type":"item.completed","item":{"type":"agent_message","text":"Done moving your post."}}')).toEqual({
      text: 'Done moving your post.',
      activity: { phase: 'writing', label: 'Writing a reply…' },
    });
    expect(parseCodexEventLine('{"type":"error","message":"401 unauthorized"}')).toEqual({
      error: '401 unauthorized',
    });
    expect(parseCodexEventLine('not json')).toBeNull();
  });

  it('translates Codex errors into plain creator-facing English', () => {
    expect(translateCodexError(new Error('ENOENT'))).toContain('not installed');
    expect(translateCodexError(new Error('401 unauthorized'))).toContain('codex login');
    expect(translateCodexError(new Error('429 rate limit'))).toContain('rate-limited');
  });
});
