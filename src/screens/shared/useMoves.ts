import { PLATFORM_NAMES } from '../../domain/board';
import { fmtDay, timePart } from '../../domain/dates';
import { DEFAULT_POST_TIMES } from '../../domain/planner';
import type { Db, ISODate } from '../../domain/types';
import { useMoveBlock, useMoveOutput } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import type { DragItem } from '../../ui';
import { WORK_NAMES } from '../../domain/calendar';

/**
 * Moving a post or work block to a day (and, on the week grid, a time), by drag or keyboard.
 * A user write: a toast with Undo, no receipt.
 */
export function useMoveToDay(db: Db | undefined) {
  const moveOutput = useMoveOutput();
  const moveBlock = useMoveBlock();
  const toast = useToast();
  // After the optimistic write lands (it awaits a query cancel first), keep keyboard focus on the item.
  const refocus = (id: string) => setTimeout(() => document.getElementById(`entry-${id}`)?.focus(), 50);

  /** `time`: set the hour (week grid). For work, `null` makes it untimed again (the all-day row). */
  return (item: DragItem, date: ISODate, time?: string | null) => {
    if (!db) return;
    const off = db.settings.daysOff.includes(date) ? " It's a day off." : '';
    if (item.kind === 'output') {
      const o = db.outputs[item.id];
      if (!o) return;
      const prev = o.scheduledAt ?? null;
      const to = `${date}T${time || (prev ? timePart(prev) : DEFAULT_POST_TIMES[o.platform])}`;
      if (prev === to) return;
      moveOutput.mutate({ id: o.id, to });
      refocus(o.id);
      const title = db.pieces[o.pieceId]?.title ?? '';
      toast({ text: `${PLATFORM_NAMES[o.platform]} post for "${title}" now ${fmtDay(date)} at ${timePart(to)}.${off}`, undo: () => moveOutput.mutate({ id: o.id, to: prev }) });
    }
    if (item.kind === 'block') {
      const b = db.blocks[item.id];
      if (!b || (b.date === date && (time === undefined || (time ?? undefined) === b.time))) return;
      const prev = { date: b.date, time: b.time };
      moveBlock.mutate({ id: b.id, date, time });
      refocus(b.id);
      const at = time ? ` at ${time}` : '';
      toast({
        text: `${WORK_NAMES[b.kind]} for "${db.pieces[b.pieceId]?.title ?? ''}" now ${fmtDay(date)}${at}.${off}`,
        undo: () => moveBlock.mutate({ id: b.id, date: prev.date, time: prev.time ?? null }),
      });
    }
  };
}
