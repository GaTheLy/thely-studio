import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { PLATFORM_NAMES } from '../domain/board';
import { agendaDays, agendaRange, stepAgenda, WORK_NAMES, type AgendaView } from '../domain/calendar';
import { changedToday } from '../domain/changes';
import { fmtDay } from '../domain/dates';
import { useDb, useToday } from '../hooks/useDb';
import { MONTH_NAMES } from '../screens/calendar/CalendarScreen';
import { entryFamily, type Entry } from '../screens/shared/CalendarEntry';
import { useMoveToDay } from '../screens/shared/useMoves';
import { AgentCaret, Button, DateField, FormatMarker, Segmented, Skeleton, Text } from '../ui';

const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/**
 * The Calendar tab as an agenda: the week or month's days down the page, from the same items as
 * the Mac's calendar. A date field on each item moves it through the Mac's drag (same toast, same Undo).
 */
export function CalendarScreen() {
  const db = useDb();
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const move = useMoveToDay(db.data);

  const view: AgendaView = params.get('view') === 'month' ? 'month' : 'week';
  const date = params.get('date');
  const anchor = isDate(date) ? date : today;
  const range = agendaRange(view, anchor);
  const go = (next: { view?: AgendaView; date: string }) =>
    setParams((p) => {
      p.set('view', next.view ?? view);
      p.set('date', next.date);
      return p;
    });
  const what = view === 'week' ? 'week' : 'month';
  const title = view === 'week' ? `${fmtDay(range.from, true)} to ${fmtDay(range.to, true)}` : `${MONTH_NAMES[Number(anchor.slice(5, 7)) - 1] ?? ''} ${anchor.slice(0, 4)}`;

  if (!db.data) return <Skeleton rows={8} label="Loading the calendar" />;
  const data = db.data;
  const marks = changedToday(data, today);

  const item = (i: Entry) => {
    const isPost = i.kind === 'post';
    const kind = isPost ? PLATFORM_NAMES[i.platform] : WORK_NAMES[i.work];
    return (
      <li key={i.id} className="flex items-center gap-3">
        <Link to={`/m/pieces/${i.pieceId}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control py-1 hover:bg-hover">
          <FormatMarker family={entryFamily(i)} hollow={!isPost} />
          <span className="flex min-w-0 flex-col">
            <Text as="span" variant="small">{i.title}</Text>
            <Text as="span" variant="caption" tone="muted" mono>
              {[i.time, kind, isPost ? undefined : `${i.hours} h`].filter(Boolean).join(' · ')}
            </Text>
          </span>
          {marks.has(i.id) && <AgentCaret />}
        </Link>
        <div className="w-36 shrink-0">
          <DateField label={`Move ${kind} for "${i.title}" to another day`} value={i.date} onCommit={(d) => move({ kind: isPost ? 'output' : 'block', id: i.id }, d)} />
        </div>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <Text as="h1" variant="section">Calendar</Text>
          <Segmented
            label="View"
            value={view}
            onChange={(v) => go({ view: v, date: anchor })}
            options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]}
          />
        </div>
        <div className="flex items-center gap-2">
          <Button icon={ChevronLeft} aria-label={`Previous ${what}`} onClick={() => go({ date: stepAgenda(view, anchor, -1) })} />
          <span className="min-w-0 flex-1 text-center"><Text as="span" variant="small" mono>{title}</Text></span>
          <Button icon={ChevronRight} aria-label={`Next ${what}`} onClick={() => go({ date: stepAgenda(view, anchor, 1) })} />
          <Button onClick={() => go({ date: today })}>Today</Button>
        </div>
      </div>
      {agendaDays(range, data).map((d) => (
        <section key={d.date} aria-label={fmtDay(d.date, true)} className="flex flex-col gap-1">
          <div className="flex items-baseline gap-2">
            <Text as="h2" variant="card" mono>{fmtDay(d.date, true)}</Text>
            {d.date === today && <Text as="span" variant="caption" tone="secondary">Today</Text>}
            {d.off && <Text as="span" variant="caption" tone="muted">Day off</Text>}
          </div>
          {d.items.length > 0 ? <ul className="flex flex-col">{d.items.map(item)}</ul> : <Text variant="caption" tone="muted">Nothing planned.</Text>}
        </section>
      ))}
      <Text variant="caption" tone="muted">Times are reminders. CDE does not post for you yet.</Text>
    </div>
  );
}
