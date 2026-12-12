import { addDays, inRange } from './dates';
import type { Db, ISODate, Piece } from './types';

const hoursText = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(1)} h`;

/** "11 h planned · 12 h available"; `over` drives the accent on the meter. */
export function capacityLabel(planned: number, available: number) {
  return { label: `${hoursText(planned)} planned · ${hoursText(available)} available`, over: planned > available };
}

/** Hours a piece still needs in the week: its work blocks there, or its format's duration if it has no blocks at all. */
export function pieceHoursInWeek(piece: Piece, weekStart: ISODate, db: Db) {
  const weekEnd = addDays(weekStart, 6);
  const blocks = Object.values(db.blocks).filter((b) => b.pieceId === piece.id);
  if (blocks.length > 0) return blocks.filter((b) => inRange(b.date, weekStart, weekEnd)).reduce((s, b) => s + b.hours, 0);
  return piece.targetDate && inRange(piece.targetDate, weekStart, weekEnd) && piece.stage !== 'published'
    ? db.settings.durations[piece.format].hours
    : 0;
}

/** Work blocks in the week, plus pieces targeted that week that have no blocks yet. */
export function committedHours(weekStart: ISODate, db: Db) {
  return Object.values(db.pieces).reduce((sum, p) => sum + pieceHoursInWeek(p, weekStart, db), 0);
}

export const availableHours = (weekStart: ISODate, db: Db) => db.settings.weeklyHours - committedHours(weekStart, db);
