import { describe, expect, it } from 'vitest';
import type { ChatMessage } from './types';
import {
  createSessionThreadId,
  formatSessionTitle,
  isBoardThread,
  isIdeasThread,
  listScopeSessions,
  sessionScopeOf,
} from './chatSessions';

const msg = (id: string, thread: string, role: 'user' | 'agent', text: string, at: string): ChatMessage => ({
  id,
  thread,
  role,
  text,
  at,
  changeIds: [],
});

describe('chatSessions', () => {
  it('recognizes base and multi-session thread IDs for ideas and board scopes', () => {
    expect(isIdeasThread('ideas')).toBe(true);
    expect(isIdeasThread('ideas:s_abc123')).toBe(true);
    expect(isIdeasThread('idea:i1')).toBe(false);
    expect(isBoardThread('board')).toBe(true);
    expect(isBoardThread('board:s_xyz')).toBe(true);
    expect(sessionScopeOf('ideas:s_1')).toBe('ideas');
    expect(sessionScopeOf('board:s_1')).toBe('board');
    expect(sessionScopeOf('piece:p1')).toBeNull();
    expect(sessionScopeOf('idea:i1')).toBeNull();
  });

  it('creates scoped session IDs', () => {
    expect(createSessionThreadId('ideas', 1000, 'abcd')).toMatch(/^ideas:s_[a-z0-9]+_abcd$/);
    expect(createSessionThreadId('board', 1000, 'wxyz')).toMatch(/^board:s_[a-z0-9]+_wxyz$/);
  });

  it('condenses Audit Profile and Remix prompts into clean session titles', () => {
    expect(
      formatSessionTitle('Audit this profile (Bedah Channel) using real data: https://www.youtube.com/@mkbhd'),
    ).toBe('Audit: youtube.com/@mkbhd');
    expect(
      formatSessionTitle('Remix "Four-day week study" in my voice: https://youtu.be/abc123'),
    ).toBe('Remix: Four-day week study');
  });

  it('lists scope sessions newest-first and ignores unrelated scopes', () => {
    const messages: Record<string, ChatMessage> = {
      m1: msg('m1', 'ideas', 'user', 'Old brainstorm', '2026-12-14T09:00'),
      m2: msg('m2', 'ideas', 'agent', 'Here are 5 ideas', '2026-12-14T09:01'),
      m3: msg('m3', 'ideas:s_2', 'user', 'Audit this profile: https://youtube.com/@mkbhd', '2026-12-16T10:00'),
      m4: msg('m4', 'board', 'user', 'Move Thursday video', '2026-12-16T11:00'),
      m5: msg('m5', 'idea:i1', 'user', 'Single idea detail chat', '2026-12-16T12:00'),
    };

    const ideasSessions = listScopeSessions(messages, 'ideas');
    expect(ideasSessions.map((s) => s.thread)).toEqual(['ideas:s_2', 'ideas']);
    expect(ideasSessions[0]?.title).toBe('Audit: youtube.com/@mkbhd');
    expect(ideasSessions[1]?.messageCount).toBe(2);

    const boardSessions = listScopeSessions(messages, 'board');
    expect(boardSessions.map((s) => s.thread)).toEqual(['board']);
  });
});
