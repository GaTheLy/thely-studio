import { addDays, datePart, inRange, timePart } from './dates';
import { familyOf } from './format';
import type { Db, FormatFamily, ID, ISODate, Output, Platform, WorkKind } from './types';

export const WORK_NAMES: Record<WorkKind, string> = { shoot: 'Shoot', edit: 'Edit', broll: 'B-roll', 'export-due': 'Export due', target: 'Target' };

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

/** How long a timed item takes on the week grid: posts are moments (30 min), work uses its hours. */
export const itemMinutes = (i: Exclude<CalendarItem, { kind: 'day-off' }>) => (i.kind === 'post' ? 30 : Math.max(30, i.hours * 60));

/**
 * Side-by-side columns for overlapping timed items in one day, like a week grid:
 * items that overlap (directly or through a chain) share a group, and each takes the
 * first free column in it. Returns the column and the group's column count per id.
 */
export function overlapColumns(events: { id: string; start: number; end: number }[]) {
  const out = new Map<string, { col: number; cols: number }>();
  const sorted = [...events].sort((a, b) => a.start - b.start || b.end - a.end);
  let group: { id: string; col: number }[] = [];
  let groupEnd = -1;
  let colEnds: number[] = [];
  const flush = () => group.forEach((g) => out.set(g.id, { col: g.col, cols: colEnds.length }));
  for (const e of sorted) {
    if (e.start >= groupEnd) {
      flush();
      group = [];
      colEnds = [];
    }
    let col = colEnds.findIndex((end) => end <= e.start);
    if (col === -1) col = colEnds.push(e.end) - 1;
    else colEnds[col] = e.end;
    group.push({ id: e.id, col });
    groupEnd = Math.max(groupEnd, e.end);
  }
  flush();
  return out;
}
