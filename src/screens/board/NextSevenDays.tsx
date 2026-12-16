import { CalendarDays, ChevronDown, ChevronUp } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { defaultTab } from '../../domain/board';
import { calendarItems, weekDays } from '../../domain/calendar';
import { addDays, fmtDay } from '../../domain/dates';
import type { Db, FormatFamily, ISODate } from '../../domain/types';
import { useStoredFlag } from '../../hooks/useStoredFlag';
import { Button, DayCell, FormatLegend } from '../../ui';
import { CalendarEntry } from '../shared/CalendarEntry';
import { useMoveToDay } from '../shared/useMoves';

/** Items shown per day before "+N more"; keeps the strip compact so the Kanban board stays visible. */
const PER_DAY = 2;

/** Today and the next six days in a compact, collapsed-by-default 7-column schedule strip. */
export function NextSevenDays({ db, today, family, marks }: { db: Db; today: ISODate; family: FormatFamily | 'all'; marks: Map<string, string> }) {
  const navigate = useNavigate();
  const move = useMoveToDay(db);
  const [open, setOpen] = useStoredFlag('cde.board.next7.v2', false);
  const days = weekDays(today);
  const items = calendarItems({ from: today, to: addDays(today, 6) }, db).filter((i) => i.kind !== 'day-off' && (family === 'all' || i.family === family));
  const count = items.length;

  return (
    <section
      aria-label="Next 7 days"
      className="overflow-hidden rounded-card border border-line bg-surface shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <CalendarDays size={14} strokeWidth={1.75} className="text-ink-3" aria-hidden />
          <h2 className="text-small font-medium text-ink">Next 7 days</h2>
          <span className="rounded-chip bg-raised px-2 py-0.5 font-mono text-micro tabular-nums text-ink-3 shadow-ring">
            {count === 0 ? 'Clear' : `${count} ${count === 1 ? 'item' : 'items'}`}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {open && (
            <div className="hidden sm:block">
              <FormatLegend />
            </div>
          )}
          <Button variant="ghost" size="sm" icon={open ? ChevronUp : ChevronDown} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Hide' : 'Show'}
          </Button>
        </div>
      </div>

      {open && (
        <div className="max-h-40 overflow-auto border-t border-line">
          <div className="grid min-w-160 grid-cols-7 divide-x divide-line">
            {days.map((d) => {
              const dayItems = items.filter((i) => i.kind !== 'day-off' && i.date === d);
              const more = dayItems.length - PER_DAY;
              return (
                <DayCell
                  variant="column"
                  key={d}
                  label={fmtDay(d)}
                  fullLabel={fmtDay(d, true)}
                  today={d === today}
                  dayOff={db.settings.daysOff.includes(d)}
                  onDropItem={(item) => move(item, d)}
                >
                  {dayItems.slice(0, PER_DAY).map((i) =>
                    i.kind === 'day-off' ? null : (
                      <CalendarEntry
                        key={i.id}
                        item={i}
                        variant="stack"
                        changed={marks.has(i.id)}
                        onMove={(to) => move({ kind: i.kind === 'post' ? 'output' : 'block', id: i.id }, to)}
                        onOpen={() => {
                          const p = db.pieces[i.pieceId];
                          if (p) navigate(`/pieces/${p.id}/${i.kind === 'post' ? 'publish' : defaultTab(p)}`);
                        }}
                      />
                    ),
                  )}
                  {more > 0 && (
                    <Link to={`/calendar?month=${d.slice(0, 7)}`} className="rounded-tag px-1.5 py-0.5 text-micro text-ink-3 hover:text-ink">
                      +{more} more
                    </Link>
                  )}
                </DayCell>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
