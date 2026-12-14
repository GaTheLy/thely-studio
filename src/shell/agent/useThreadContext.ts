import { useMatches, useSearchParams } from 'react-router';
import { fmtDay, weekStartOf } from '../../domain/dates';
import { threadContext } from '../../domain/phone';
import type { Db } from '../../domain/types';
import { useToday } from '../../hooks/useDb';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Which conversation the panel shows, and what the agent is looking at:
 * each piece and each idea has its own thread; the board and calendar share one;
 * the idea bank and finds share another.
 */
export function useThreadContext(db: Db | undefined) {
  const matches = useMatches();
  const [params] = useSearchParams();
  const today = useToday();
  const leaf = matches[matches.length - 1];
  const path = leaf?.pathname ?? '';
  const ideaId = path.startsWith('/ideas/') && leaf?.params.ideaId ? leaf.params.ideaId : undefined;
  const pieceId = path.startsWith('/pieces/') ? leaf?.params.id : undefined;

  if (pieceId) {
    // "script v3, 1 comment": what the agent reads when you ask it something here.
    const script = db?.scripts[pieceId];
    const comments = script?.blocks.reduce((n, b) => n + (b.comments?.length ?? 0), 0) ?? 0;
    const what = db?.pieces[pieceId]?.format === 'article' ? 'draft' : 'script';
    return { thread: `piece:${pieceId}`, context: script ? `${what} v${script.version}${comments ? `, ${comments} ${comments === 1 ? 'comment' : 'comments'}` : ''}` : threadContext(db, `piece:${pieceId}`) };
  }
  if (ideaId) return { thread: `idea:${ideaId}`, context: threadContext(db, `idea:${ideaId}`) };
  if (path.startsWith('/ideas')) return { thread: 'ideas', context: threadContext(db, 'ideas') };
  if (path === '/calendar') {
    const date = params.get('date') ?? `${params.get('month') ?? today.slice(0, 7)}-01`;
    return { thread: 'board', context: params.get('view') === 'week' ? `week of ${fmtDay(weekStartOf(date), true)}` : (MONTHS[Number(date.slice(5, 7)) - 1] ?? 'calendar') };
  }
  return { thread: 'board', context: threadContext(db, 'board') };
}
