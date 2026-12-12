import { addDays, datePart, inRange, timePart } from './dates';
import { familyOf } from './format';
import type { Db, FormatFamily, ID, ISODate, Output, Platform, WorkKind } from './types';

export type CalendarItem =
  | { kind: 'post'; id: ID; date: ISODate; time: string; pieceId: ID; title: string; platform: Platform; label: string; family: FormatFamily; status: Output['status'] }
  | { kind: 'work'; id: ID; date: ISODate; time?: string; pieceId: ID; title: string; work: WorkKind; hours: number; label?: string; family: FormatFamily }
  | { kind: 'day-off'; id: string; date: ISODate };

/** Every scheduled output (one item each), every work block, and days off, in the range. */
export function calendarItems(range: { from: ISODate; to: ISODate }, db: Db): CalendarItem[] {
  const items: CalendarItem[] = [];
  for (const o of Object.values(db.outputs)) {
    const piece = db.pieces[o.pieceId];
    if (!o.scheduledAt || !piece || !inRange(datePart(o.scheduledAt), range.from, range.to)) continue;
    items.push({ kind: 'post', id: o.id, date: datePart(o.scheduledAt), time: timePart(o.scheduledAt), pieceId: o.pieceId, title: piece.title, platform: o.platform, label: o.label, family: familyOf(piece.format), status: o.status });
  }
  for (const b of Object.values(db.blocks)) {
    const piece = db.pieces[b.pieceId];
    if (!piece || !inRange(b.date, range.from, range.to)) continue;
    items.push({ kind: 'work', id: b.id, date: b.date, time: b.time, pieceId: b.pieceId, title: piece.title, work: b.kind, hours: b.hours, label: b.label, family: familyOf(piece.format) });
  }
  for (const d of db.settings.daysOff) {
    if (inRange(d, range.from, range.to)) items.push({ kind: 'day-off', id: `off-${d}`, date: d });
  }
  const t = (i: CalendarItem) => (i.kind === 'day-off' ? '' : (i.time ?? '99:99'));
  return items.sort((a, b) => a.date.localeCompare(b.date) || t(a).localeCompare(t(b)));
}

/** Outputs with no time yet: the calendar's unscheduled tray. */
export const unscheduledOutputs = (db: Db) => Object.values(db.outputs).filter((o) => !o.scheduledAt && o.status !== 'posted');

export const weekDays = (weekStart: ISODate) => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
