import { PLATFORM_NAMES } from '../../domain/board';
import { datePart, fmtDay, timePart } from '../../domain/dates';
import { DEFAULT_POST_TIMES } from '../../domain/planner';
import type { Db, ISODate } from '../../domain/types';
import { useMoveBlock, useMoveOutput } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import type { DragItem } from '../../ui';
import { WORK_NAMES } from './CalendarEntry';

/** Moving a post or work block to a day, by drag or keyboard. A user write: a toast with Undo, no receipt. */
export function useMoveToDay(db: Db | undefined) {
  const moveOutput = useMoveOutput();
  const moveBlock = useMoveBlock();
  const toast = useToast();

  // The item reappears in another day; keep keyboard focus on it.
  // After the optimistic write lands (it awaits a query cancel first).
  const refocus = (id: string) => setTimeout(() => document.getElementById(`entry-${id}`)?.focus(), 50);

  return (item: DragItem, date: ISODate) => {
    if (!db) return;
    const off = db.settings.daysOff.includes(date) ? " It's a day off." : '';
    if (item.kind === 'output') {
      const o = db.outputs[item.id];
      if (!o) return;
      const prev = o.scheduledAt ?? null;
      if (prev && datePart(prev) === date) return;
      const to = `${date}T${prev ? timePart(prev) : DEFAULT_POST_TIMES[o.platform]}`;
      moveOutput.mutate({ id: o.id, to });
      refocus(o.id);
      const title = db.pieces[o.pieceId]?.title ?? '';
      toast({ text: `${PLATFORM_NAMES[o.platform]} post for "${title}" now ${fmtDay(date)} at ${timePart(to)}.${off}`, undo: () => moveOutput.mutate({ id: o.id, to: prev }) });
    }
    if (item.kind === 'block') {
      const b = db.blocks[item.id];
      if (!b || b.date === date) return;
      const prev = b.date;
      moveBlock.mutate({ id: b.id, date });
      refocus(b.id);
      toast({ text: `${WORK_NAMES[b.kind]} for "${db.pieces[b.pieceId]?.title ?? ''}" now ${fmtDay(date)}.${off}`, undo: () => moveBlock.mutate({ id: b.id, date: prev }) });
    }
  };
}
