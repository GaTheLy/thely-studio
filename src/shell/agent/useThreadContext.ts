import { useMatches, useSearchParams } from 'react-router';
import type { MultiSessionScope } from '../../domain/chatSessions';
import { fmtDay, weekStartOf } from '../../domain/dates';
import { threadContext } from '../../domain/phone';
import type { Db } from '../../domain/types';
import { useToday } from '../../hooks/useDb';
import { useActiveSessionThread } from './activeSession';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Which conversation the panel shows, and what the agent is looking at:
 * - Each piece and each idea detail page has its own dedicated persistent thread.
 * - Ideas/Finds supports multiple sessions (`scope: 'ideas'`).
 * - Board & Calendar share a multi-session list (`scope: 'board'`).
 */
export function useThreadContext(db: Db | undefined): {
  thread: string;
  context: string;
  scope: MultiSessionScope | null;
} {
  const matches = useMatches();
  const [params] = useSearchParams();
  const today = useToday();
  const activeIdeas = useActiveSessionThread('ideas');
  const activeBoard = useActiveSessionThread('board');
  const leaf = matches[matches.length - 1];
  const path = leaf?.pathname ?? '';
  const ideaId = path.startsWith('/ideas/') && leaf?.params.ideaId ? leaf.params.ideaId : undefined;
  const pieceId = path.startsWith('/pieces/') ? leaf?.params.id : undefined;

  if (pieceId) {
    // "script v3, 1 comment": what the agent reads when you ask it something here.
    const script = db?.scripts[pieceId];
    const comments = script?.blocks.reduce((n, b) => n + (b.comments?.length ?? 0), 0) ?? 0;
    const what = db?.pieces[pieceId]?.format === 'article' ? 'draft' : 'script';
    return {
      thread: `piece:${pieceId}`,
      context: script
        ? `${what} v${script.version}${comments ? `, ${comments} ${comments === 1 ? 'comment' : 'comments'}` : ''}`
        : threadContext(db, `piece:${pieceId}`),
      scope: null,
    };
  }
  if (ideaId) {
    return { thread: `idea:${ideaId}`, context: threadContext(db, `idea:${ideaId}`), scope: null };
  }
  if (path.startsWith('/ideas')) {
    return { thread: activeIdeas, context: threadContext(db, activeIdeas), scope: 'ideas' };
  }
  if (path === '/calendar') {
    const date = params.get('date') ?? `${params.get('month') ?? today.slice(0, 7)}-01`;
    return {
      thread: activeBoard,
      context:
        params.get('view') === 'week'
          ? `week of ${fmtDay(weekStartOf(date), true)}`
          : (MONTHS[Number(date.slice(5, 7)) - 1] ?? 'calendar'),
      scope: 'board',
    };
  }
  return { thread: activeBoard, context: threadContext(db, activeBoard), scope: 'board' };
}
