import type { ChatMessage } from './types';

export type MultiSessionScope = 'ideas' | 'board';

export interface ChatSessionSummary {
  thread: string;
  scope: MultiSessionScope;
  title: string;
  updatedAt: string;
  messageCount: number;
}

export function isIdeasThread(thread: string): boolean {
  return thread === 'ideas' || thread.startsWith('ideas:');
}

export function isBoardThread(thread: string): boolean {
  return thread === 'board' || thread.startsWith('board:');
}

export function sessionScopeOf(thread: string): MultiSessionScope | null {
  if (isIdeasThread(thread)) return 'ideas';
  if (isBoardThread(thread)) return 'board';
  return null;
}

export function createSessionThreadId(scope: MultiSessionScope, now = Date.now(), suffix?: string): string {
  const rand = suffix ?? Math.random().toString(36).slice(2, 6);
  return `${scope}:s_${now.toString(36)}_${rand}`;
}

/** Derives a concise, human-friendly session title from the first user prompt. */
export function formatSessionTitle(rawText: string, maxLen = 54): string {
  const clean = rawText.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Untitled chat';

  // Condense known structured dock prompts so history items scan cleanly.
  const auditMatch = /^Audit this profile.*?:\s*(https?:\/\/\S+)/i.exec(clean);
  if (auditMatch?.[1]) {
    const shortUrl = auditMatch[1].replace(/^https?:\/\/(?:www\.)?/i, '').replace(/\/$/, '');
    return clip(`Audit: ${shortUrl}`, maxLen);
  }
  const remixMatch = /^Remix\s+(?:"([^"]+)"|this video)\s+in my voice:\s*(https?:\/\/\S+)/i.exec(clean);
  if (remixMatch) {
    const label = remixMatch[1] ?? remixMatch[2]?.replace(/^https?:\/\/(?:www\.)?/i, '').replace(/\/$/, '') ?? '';
    return clip(`Remix: ${label}`, maxLen);
  }

  return clip(clean, maxLen);
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/**
 * Lists all non-empty chat sessions for a given multi-session scope (`ideas` or `board`),
 * ordered by most recent message first.
 */
export function listScopeSessions(
  messages: Record<string, ChatMessage>,
  scope: MultiSessionScope,
): ChatSessionSummary[] {
  const match = scope === 'ideas' ? isIdeasThread : isBoardThread;
  const byThread = new Map<string, ChatMessage[]>();

  for (const m of Object.values(messages)) {
    if (!match(m.thread)) continue;
    const list = byThread.get(m.thread);
    if (list) list.push(m);
    else byThread.set(m.thread, [m]);
  }

  const out: ChatSessionSummary[] = [];
  for (const [thread, list] of byThread) {
    list.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
    const firstUser = list.find((m) => m.role === 'user');
    const latest = list[list.length - 1];
    out.push({
      thread,
      scope,
      title: formatSessionTitle(firstUser?.text ?? list[0]?.text ?? ''),
      updatedAt: latest?.at ?? '',
      messageCount: list.length,
    });
  }

  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.thread.localeCompare(b.thread));
}
