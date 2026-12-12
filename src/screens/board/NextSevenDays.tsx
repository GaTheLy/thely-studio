import { ChevronDown, ChevronUp } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { defaultTab } from '../../domain/board';
import { calendarItems, weekDays } from '../../domain/calendar';
import { addDays, fmtDay } from '../../domain/dates';
import type { Db, FormatFamily, ISODate } from '../../domain/types';
import { useStoredFlag } from '../../hooks/useStoredFlag';
import { Button, DayCell, FormatLegend, Panel, Text } from '../../ui';
import { CalendarEntry } from '../shared/CalendarEntry';
import { useMoveToDay } from '../shared/useMoves';

/** Items shown per day before "+N more"; the strip stays a glance, the calendar has the rest. */
const PER_DAY = 3;

/** Today and the next six days, one line per item: posts filled, work outlined, days off hatched. */
export function NextSevenDays({ db, today, family, marks }: { db: Db; today: ISODate; family: FormatFamily | 'all'; marks: Map<string, string> }) {
  const navigate = useNavigate();
  const move = useMoveToDay(db);
  const [open, setOpen] = useStoredFlag('cde.board.next7', true);
  const days = weekDays(today);
  const items = calendarItems({ from: today, to: addDays(today, 6) }, db).filter((i) => i.kind !== 'day-off' && (family === 'all' || i.family === family));
  const count = items.length;

  return (
    <Panel>
      <section aria-label="Next 7 days" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-2">
            <Text as="h2" variant="section">Next 7 days</Text>
            {!open && <Text as="span" tone="muted" mono>{count} items</Text>}
          </div>
          <div className="flex items-center gap-4">
            {open && <FormatLegend />}
            <Button variant="ghost" size="sm" icon={open ? ChevronUp : ChevronDown} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? 'Hide' : 'Show'}
            </Button>
          </div>
        </div>
        {open && (
          <div className="grid grid-cols-7 gap-2">
            {days.map((d) => {
              const today_ = items.filter((i) => i.kind !== 'day-off' && i.date === d);
              const more = today_.length - PER_DAY;
              return (
                <DayCell variant="column" key={d} label={fmtDay(d)} fullLabel={fmtDay(d, true)} today={d === today} dayOff={db.settings.daysOff.includes(d)} onDropItem={(item) => move(item, d)}>
                  {today_.slice(0, PER_DAY).map((i) =>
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
                    <Link to={`/calendar?month=${d.slice(0, 7)}`} className="rounded-tag px-1 text-caption text-ink-3 hover:text-ink">
                      +{more} more
                    </Link>
                  )}
                </DayCell>
              );
            })}
          </div>
        )}
      </section>
    </Panel>
  );
}
