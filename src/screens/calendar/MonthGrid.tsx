import { useNavigate } from 'react-router';
import { defaultTab } from '../../domain/board';
import { calendarItems } from '../../domain/calendar';
import { addDays, fmtDay, weekStartOf } from '../../domain/dates';
import type { Db, ISODate } from '../../domain/types';
import { DayCell, Text, type DragItem } from '../../ui';
import { CalendarEntry } from '../shared/CalendarEntry';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Six weeks from the Monday on or before the 1st. One item per output; work outlined. */
export function MonthGrid({ db, month, today, marks, onMove }: { db: Db; month: string; today: ISODate; marks: Map<string, string>; onMove: (item: DragItem, date: ISODate) => void }) {
  const navigate = useNavigate();
  const start = weekStartOf(`${month}-01`);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const items = calendarItems({ from: days[0] ?? start, to: days[41] ?? start }, db);

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-7 gap-2" aria-hidden>
        {WEEKDAYS.map((d) => <div key={d} className="px-1.5"><Text variant="caption" tone="muted">{d}</Text></div>)}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {days.map((d) => (
          <DayCell
            key={d}
            label={String(Number(d.slice(8)))}
            fullLabel={fmtDay(d, true)}
            today={d === today}
            muted={!d.startsWith(month)}
            dayOff={db.settings.daysOff.includes(d)}
            onDropItem={(item) => onMove(item, d)}
          >
            {items.map((i) =>
              i.kind === 'day-off' || i.date !== d ? null : (
                <CalendarEntry
                  key={i.id}
                  item={i}
                  changed={marks.has(i.id)}
                  onMove={(to) => onMove({ kind: i.kind === 'post' ? 'output' : 'block', id: i.id }, to)}
                  onOpen={() => {
                    const p = db.pieces[i.pieceId];
                    if (p) navigate(`/pieces/${p.id}/${i.kind === 'post' ? 'publish' : defaultTab(p)}`);
                  }}
                />
              ),
            )}
          </DayCell>
        ))}
      </div>
    </div>
  );
}
