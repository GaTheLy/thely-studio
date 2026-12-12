import { useNavigate, useSearchParams } from 'react-router';
import { defaultTab } from '../domain/board';
import type { AgentChange, Db } from '../domain/types';

/** Carets and receipts link to each other: a caret selects its receipt (?change=id), a receipt opens its target. */
export function useChangeLink() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  return {
    selected: params.get('change') ?? undefined,
    select: (id: string) =>
      setParams((p) => {
        p.set('change', id);
        return p;
      }),
    open: (change: AgentChange, db: Db) => {
      const t = change.target;
      if (t?.kind === 'plan') return navigate(db.plans[t.id] ? `/ideas/plans/${t.id}` : '/ideas/plans');
      if (t?.kind === 'idea') return navigate(db.ideas[t.id] ? `/ideas/${t.id}` : '/ideas');
      if (t?.kind === 'find') return navigate('/ideas/inbox');
      const pieceId = t?.kind === 'piece' ? t.id : t?.kind === 'output' ? db.outputs[t.id]?.pieceId : t?.kind === 'task' ? db.tasks[t.id]?.pieceId : undefined;
      const piece = pieceId ? db.pieces[pieceId] : undefined;
      if (piece) navigate(`/pieces/${piece.id}/${defaultTab(piece)}`);
    },
  };
}
