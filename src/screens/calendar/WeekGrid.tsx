import { useEffect, useRef } from 'react';
import { calendarItems, itemMinutes, overlapColumns, weekDays } from '../../domain/calendar';
import { addDays, fmtDay, fromMinutes, toMinutes } from '../../domain/dates';
import type { Db, ISODate } from '../../domain/types';
import { DayNumber, DropZone, Text, type DragItem } from '../../ui';
import { CalendarEntry, type Entry } from '../shared/CalendarEntry';

/** px per hour; matches the h-12 hour rows. */
const HOUR = 48;
const SNAP = 15;
const HOURS = Array.from({ length: 24 }, (_, h) => h);

/**
 * The week as a time grid: an all-day row for untimed work, then 24 hours that open
 * at 07:00. Posts sit at their time (30 min), work at its time for its hours; items
 * that overlap share the width. Drop anywhere to set the day and time (15 min steps).
 */
export function WeekGrid({ db, weekStart, today, marks, onMove, onOpen }: {
  db: Db;
  weekStart: ISODate;
  today: ISODate;
  marks: Map<string, string>;
  onMove: (item: DragItem, date: ISODate, time?: string | null) => void;
  onOpen: (item: Entry) => void;
}) {
  const days = weekDays(weekStart);
  const items = calendarItems({ from: weekStart, to: addDays(weekStart, 6) }, db).filter((i): i is Entry => i.kind !== 'day-off');
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 7 * HOUR;
  }, []);

  const move = (i: Entry) => (d: ISODate, t?: string) => onMove({ kind: i.kind === 'post' ? 'output' : 'block', id: i.id }, d, t);
  const off = (d: ISODate) => db.settings.daysOff.includes(d);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-x-auto rounded-card bg-surface shadow-card">
      <div className="flex min-h-0 min-w-150 flex-1 flex-col">
        {/* Day headers */}
        <div className="flex border-b border-line">
          <div className="w-14 shrink-0" />
          {days.map((d) => (
            <div key={d} className="flex min-w-0 flex-1 items-center gap-1.5 border-l border-line px-2 py-2">
              <Text as="span" variant="caption" tone="muted">{fmtDay(d).slice(0, 3)}</Text>
              <DayNumber today={d === today}>{Number(d.slice(8))}</DayNumber>
            </div>
          ))}
        </div>

        {/* All day: untimed work and days off */}
        <div className="flex border-b border-line">
          <div className="w-14 shrink-0 px-1 py-2 text-right"><Text as="span" variant="micro" tone="muted">All day</Text></div>
          {days.map((d) => (
            <div key={d} className={`min-w-0 flex-1 border-l border-line p-1 ${off(d) ? 'hatch' : ''}`}>
              <DropZone label={`${fmtDay(d, true)}, all day`} onDropItem={(item) => onMove(item, d, null)}>
                {off(d) && <Text as="span" variant="caption" tone="faint">Day off</Text>}
                {items.filter((i) => i.date === d && !i.time).map((i) => (
                  <CalendarEntry key={i.id} item={i} changed={marks.has(i.id)} vertical="time" onMove={move(i)} onOpen={() => onOpen(i)} />
                ))}
                <span className="min-h-5" />
              </DropZone>
            </div>
          ))}
        </div>

        {/* Hours */}
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex h-288">
            <div className="relative w-14 shrink-0">
              {HOURS.map((h) => (
                <span key={h} className="absolute right-2 -translate-y-1/2 font-mono text-micro text-ink-3" style={{ top: h * HOUR }}>
                  {h === 0 ? '' : `${String(h).padStart(2, '0')}:00`}
                </span>
              ))}
            </div>
            {days.map((d) => {
              const timed = items.filter((i) => i.date === d && i.time);
              const cols = overlapColumns(timed.map((i) => ({ id: i.id, start: toMinutes(i.time ?? '00:00'), end: toMinutes(i.time ?? '00:00') + itemMinutes(i) })));
              return (
                <div key={d} className={`flex min-w-0 flex-1 flex-col border-l border-line ${off(d) ? 'hatch' : ''}`}>
                  <DropZone
                    fill
                    label={`${fmtDay(d, true)}, by time`}
                    onDropItem={(item, e) => {
                      const top = e.currentTarget.getBoundingClientRect().top;
                      const minutes = Math.round(((e.clientY - top) / HOUR) * 60 / SNAP) * SNAP;
                      onMove(item, d, fromMinutes(Math.min(minutes, 24 * 60 - SNAP)));
                    }}
                  >
                    {HOURS.map((h) => <div key={h} className="pointer-events-none absolute inset-x-0 h-12 border-t border-line" style={{ top: h * HOUR }} />)}
                    {timed.map((i) => {
                      const start = toMinutes(i.time ?? '00:00');
                      const c = cols.get(i.id) ?? { col: 0, cols: 1 };
                      const height = Math.max(22, (itemMinutes(i) / 60) * HOUR - 2);
                      return (
                        <CalendarEntry
                          key={i.id}
                          item={i}
                          variant="block"
                          vertical="time"
                          changed={marks.has(i.id)}
                          oneLine={height < 36}
                          style={{ top: (start / 60) * HOUR, height, left: `${(c.col / c.cols) * 100}%`, width: `${100 / c.cols}%` }}
                          onMove={move(i)}
                          onOpen={() => onOpen(i)}
                        />
                      );
                    })}
                  </DropZone>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
