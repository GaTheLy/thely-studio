import { useEffect, useRef, useState } from 'react';
import { calendarItems } from '../../domain/calendar';
import { addDays, daysBetween, fmtDay, weekStartOf } from '../../domain/dates';
import type { Db, ISODate } from '../../domain/types';
import { DayCell, Popover, type DragItem } from '../../ui';
import { CalendarEntry, type Entry } from '../shared/CalendarEntry';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ROWS: Record<number, string> = { 4: 'grid-rows-4', 5: 'grid-rows-5', 6: 'grid-rows-6' };
/** Height of one line item plus its gap, and of the day number row: px, matching the classes below. */
const LINE = 24;
const HEAD = 30;

/**
 * The month as equal squares that fill the space. Each day shows what fits, then
 * "+N more", which opens that day's full list.
 */
export function MonthGrid({ db, month, today, marks, onMove, onOpen }: {
  db: Db;
  month: string;
  today: ISODate;
  marks: Map<string, string>;
  onMove: (item: DragItem, date: ISODate, time?: string) => void;
  onOpen: (item: Entry) => void;
}) {
  const start = weekStartOf(`${month}-01`);
  const last = addDays(`${shiftMonth(month)}-01`, -1);
  const weeks = Math.ceil((daysBetween(start, last) + 1) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  const items = calendarItems({ from: start, to: days[days.length - 1] ?? start }, db).filter((i): i is Entry => i.kind !== 'day-off');

  const grid = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(3);
  const [open, setOpen] = useState<{ date: ISODate; anchor: HTMLElement } | null>(null);

  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFit(Math.max(1, Math.floor((el.clientHeight / weeks - HEAD) / LINE))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [weeks]);

  const entry = (i: Entry, variant: 'line' | 'stack' = 'line') => (
    <CalendarEntry key={i.id} item={i} variant={variant} changed={marks.has(i.id)} onMove={(d, t) => onMove({ kind: i.kind === 'post' ? 'output' : 'block', id: i.id }, d, t)} onOpen={() => onOpen(i)} />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-x-auto rounded-card bg-surface shadow-card">
      <div className="flex min-h-0 min-w-150 flex-1 flex-col">
        <div className="grid grid-cols-7 border-b border-line" aria-hidden>
          {WEEKDAYS.map((d) => <div key={d} className="px-2 py-2 text-caption text-ink-3">{d}</div>)}
        </div>
        {/* gap-px over a line-coloured track draws the hairlines; equal rows fill the height. */}
        <div ref={grid} className={`grid min-h-0 flex-1 grid-cols-7 gap-px bg-line ${ROWS[weeks] ?? 'grid-rows-6'}`}>
          {days.map((d) => {
            const mine = items.filter((i) => i.date === d);
            const shown = mine.length > fit ? mine.slice(0, fit - 1) : mine;
            const more = mine.length - shown.length;
            return (
              <DayCell
                key={d}
                label={d.endsWith('-01') ? fmtDay(d, true).slice(4) : String(Number(d.slice(8)))}
                fullLabel={fmtDay(d, true)}
                today={d === today}
                muted={!d.startsWith(month)}
                dayOff={db.settings.daysOff.includes(d)}
                onDropItem={(item) => onMove(item, d)}
              >
                {shown.map((i) => entry(i))}
                {more > 0 && (
                  <button
                    type="button"
                    className="rounded-tag px-2 text-left text-caption font-medium text-ink-2 hover:bg-hover"
                    onClick={(e) => setOpen({ date: d, anchor: e.currentTarget })}
                  >
                    {more} more
                  </button>
                )}
              </DayCell>
            );
          })}
        </div>
      </div>
      {open && (
        <Popover anchor={open.anchor} title={fmtDay(open.date, true)} onClose={() => setOpen(null)}>
          {items.filter((i) => i.date === open.date).map((i) => entry(i, 'stack'))}
        </Popover>
      )}
    </div>
  );
}

export const shiftMonth = (m: string, n = 1) => {
  const y = Number(m.slice(0, 4));
  const mo = Number(m.slice(5)) - 1 + n;
  const d = new Date(Date.UTC(y, mo, 1));
  return d.toISOString().slice(0, 7);
};
