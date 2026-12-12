import { useNavigate } from 'react-router';
import { defaultTab } from '../../domain/board';
import { calendarItems, weekDays } from '../../domain/calendar';
import { addDays, fmtDay } from '../../domain/dates';
import type { Db, FormatFamily, ISODate } from '../../domain/types';
import { DayCell, FormatLegend, Panel, Text } from '../../ui';
import { CalendarEntry } from '../shared/CalendarEntry';
import { useMoveToDay } from '../shared/useMoves';

/** Today and the next six days: posts filled, work outlined, days off hatched. */
export function NextSevenDays({ db, today, family, marks }: { db: Db; today: ISODate; family: FormatFamily | 'all'; marks: Map<string, string> }) {
  const navigate = useNavigate();
  const move = useMoveToDay(db);
  const days = weekDays(today);
  const items = calendarItems({ from: today, to: addDays(today, 6) }, db).filter((i) => i.kind !== 'day-off' && (family === 'all' || i.family === family));

  return (
    <Panel>
      <section aria-label="Next 7 days" className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-4">
        <Text as="h2" variant="section">Next 7 days</Text>
        <FormatLegend />
      </div>
      {/* Below about 560 px the days scroll sideways instead of breaking words. */}
      <div className="overflow-x-auto">
      <div className="grid min-w-140 grid-cols-7 gap-2">
        {days.map((d) => (
          <DayCell variant="column" key={d} label={fmtDay(d)} fullLabel={fmtDay(d, true)} today={d === today} dayOff={db.settings.daysOff.includes(d)} onDropItem={(item) => move(item, d)}>
            {items.map((i) =>
              i.kind === 'day-off' || i.date !== d ? null : (
                <CalendarEntry
                  key={i.id}
                  item={i}
                  clamp={false}
                  changed={marks.has(i.id)}
                  onMove={(to) => move({ kind: i.kind === 'post' ? 'output' : 'block', id: i.id }, to)}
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
      </section>
    </Panel>
  );
}
