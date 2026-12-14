import { addDays, datePart, daysBetween, fmtDay } from './dates';
import type { Db, ID, ISODate } from './types';

export interface SlipOption {
  id: 'film' | 'stock' | 'move';
  title: string;
  consequence: string;
  /** film: the new date for the overdue work */
  date?: ISODate;
  /** move: how many days the piece and its outputs shift */
  shiftDays?: number;
}

export interface Slip {
  id: ID; // the task id
  taskId: ID;
  pieceId: ID;
  blockId: ID;
  title: string;
  blockDate: ISODate;
  options: SlipOption[];
}

/** Overdue tasks whose blocked work block is still ahead, each with options. Changes nothing. */
export function slips(db: Db, today: ISODate): Slip[] {
  const off = new Set(db.settings.daysOff);
  const nextOpen = (d: ISODate) => {
    let x = d;
    while (off.has(x)) x = addDays(x, 1);
    return x;
  };
  const out: Slip[] = [];

  for (const task of Object.values(db.tasks)) {
    const block = task.blocks ? db.blocks[task.blocks] : undefined;
    const piece = db.pieces[task.pieceId];
    if (task.done || !task.due || !block || !piece || datePart(task.due) >= today || block.date < today) continue;

    const options: SlipOption[] = [];
    const film = nextOpen(addDays(today, 1));
    if (film < block.date) {
      options.push({ id: 'film', title: `Film ${fmtDay(film)} at 07:00`, consequence: `Export still makes ${fmtDay(block.date)}.`, date: film });
    }
    const missing = Object.values(db.shots).filter((s) => s.pieceId === piece.id && !s.done).length;
    if (missing > 0) {
      options.push({ id: 'stock', title: 'Use stock footage', consequence: `Nothing moves. ${missing} ${missing === 1 ? 'shot uses a stock clip' : 'shots use stock clips'}.` });
    }
    const shiftDays = daysBetween(datePart(task.due), today) + 1;
    const main = Object.values(db.outputs).find((o) => o.pieceId === piece.id && o.kind === 'main' && o.scheduledAt);
    if (main?.scheduledAt) {
      const moved = nextOpen(addDays(datePart(main.scheduledAt), shiftDays));
      const what = piece.format === 'long-video' || piece.format === 'short' ? 'the video' : 'the piece';
      options.push({ id: 'move', title: `Move ${what} to ${fmtDay(moved)}`, consequence: 'Its other posts move with it.', shiftDays: daysBetween(datePart(main.scheduledAt), moved) });
    }
    out.push({ id: task.id, taskId: task.id, pieceId: piece.id, blockId: block.id, title: task.title, blockDate: block.date, options });
  }
  return out;
}

/** The slip on one piece, if it has one. */
export const slipFor = (db: Db, today: ISODate, pieceId: ID): Slip | undefined => slips(db, today).find((s) => s.pieceId === pieceId);
