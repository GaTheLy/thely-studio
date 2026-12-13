import { useMatches, useSearchParams } from 'react-router';
import { fmtDay, weekStartOf } from '../../domain/dates';
import { FORMAT_NAMES } from '../../domain/format';
import type { Db } from '../../domain/types';
import { useToday } from '../../hooks/useDb';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Which conversation the panel shows, and what the agent is looking at:
 * each piece and each idea has its own thread; the board and calendar share one;
 * the idea bank, inbox and plans share another.
 */
export function useThreadContext(db: Db | undefined) {
  const matches = useMatches();
  const [params] = useSearchParams();
  const today = useToday();
  const leaf = matches[matches.length - 1];
  const path = leaf?.pathname ?? '';
  const ideaId = path.startsWith('/ideas/') && leaf?.params.ideaId ? leaf.params.ideaId : undefined;
  const planId = leaf?.params.planId;
  const pieceId = path.startsWith('/pieces/') ? leaf?.params.id : undefined;

  if (pieceId) {
    // "script v3, 1 comment": what the agent reads when you ask it something here.
    const script = db?.scripts[pieceId];
    const comments = script?.blocks.reduce((n, b) => n + (b.comments?.length ?? 0), 0) ?? 0;
    const what = db?.pieces[pieceId]?.format === 'article' ? 'draft' : 'script';
    return { thread: `piece:${pieceId}`, context: script ? `${what} v${script.version}${comments ? `, ${comments} ${comments === 1 ? 'comment' : 'comments'}` : ''}` : (db?.pieces[pieceId]?.title ?? 'this piece') };
  }
  if (ideaId) {
    // One conversation per idea; what you ask goes to the format whose brief is open.
    const idea = db?.ideas[ideaId];
    const fmt = idea?.formats.find((f) => f.id === params.get('format')) ?? idea?.formats[0];
    return {
      thread: `idea:${ideaId}`,
      target: fmt ? `idea:${ideaId}:${fmt.id}` : undefined,
      context: idea ? `${idea.title}${fmt ? ` · ${FORMAT_NAMES[fmt.format].toLowerCase()} brief` : ''}` : 'this idea',
    };
  }
  if (path.startsWith('/ideas')) {
    const plan = planId ? db?.plans[planId] : undefined;
    return { thread: 'ideas', context: plan ? `plan for the week of ${fmtDay(plan.weekStart, true)}` : 'your idea bank, inbox and plans' };
  }
  if (path === '/calendar') {
    const date = params.get('date') ?? `${params.get('month') ?? today.slice(0, 7)}-01`;
    return { thread: 'board', context: params.get('view') === 'week' ? `week of ${fmtDay(weekStartOf(date), true)}` : (MONTHS[Number(date.slice(5, 7)) - 1] ?? 'calendar') };
  }
  return { thread: 'board', context: 'board' };
}
