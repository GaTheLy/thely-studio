import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { defaultTab } from '../../domain/board';
import { changedToday } from '../../domain/changes';
import { addDays, isDate, monthName, shiftMonth, weekStartOf } from '../../domain/dates';
import { useDb, useToday } from '../../hooks/useDb';
import { Button, EmptyState, FormatLegend, LinkButton, LoadError, PageHeader, Segmented, Skeleton, Text } from '../../ui';
import type { Entry } from '../shared/CalendarEntry';
import { useMoveToDay } from '../shared/useMoves';
import { MonthGrid } from './MonthGrid';
import { UnscheduledTray } from './UnscheduledTray';
import { WeekGrid } from './WeekGrid';


/** Month or week, chosen in the URL (?view=week&date=…), so Back and reload keep it. */
export function CalendarScreen() {
  const db = useDb();
  const today = useToday();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const move = useMoveToDay(db.data);

  const view = params.get('view') === 'week' ? 'week' : 'month';
  const monthParam = params.get('month');
  const anchor = isDate(params.get('date')) ? (params.get('date') as string) : monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? `${monthParam}-01` : today;
  const month = anchor.slice(0, 7);
  const weekStart = weekStartOf(anchor === `${month}-01` && month === today.slice(0, 7) ? today : anchor);

  const go = (next: { view?: string; date: string }) =>
    setParams((p) => {
      p.delete('month');
      p.set('view', next.view ?? view);
      p.set('date', next.date);
      return p;
    });
  const step = (n: number) => go({ date: view === 'month' ? `${shiftMonth(month, n)}-01` : addDays(weekStart, n * 7) });
  const weekEndMonth = addDays(weekStart, 6).slice(0, 7);
  const title =
    view === 'month' || weekStart.slice(0, 7) === weekEndMonth
      ? { name: monthName(view === 'month' ? month : weekStart.slice(0, 7)), year: (view === 'month' ? month : weekStart).slice(0, 4) }
      : { name: `${monthName(weekStart.slice(0, 7)).slice(0, 3)} – ${monthName(weekEndMonth).slice(0, 3)}`, year: weekEndMonth.slice(0, 4) };

  const open = (i: Entry) => {
    const p = db.data?.pieces[i.pieceId];
    if (p) navigate(`/pieces/${p.id}/${i.kind === 'post' ? 'publish' : defaultTab(p)}`);
  };

  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={10} label="Loading the calendar" />;
  const marks = changedToday(db.data, today);

  return (
    <div className="flex h-full min-h-0 flex-col gap-6">
      <PageHeader
        title={<>{title.name} <Text as="span" variant="page" tone="muted">{title.year}</Text></>}
        actions={
          <>
            <Button icon={ChevronLeft} aria-label={view === 'month' ? 'Previous month' : 'Previous week'} onClick={() => step(-1)} />
            <Button onClick={() => go({ date: today })}>Today</Button>
            <Button icon={ChevronRight} aria-label={view === 'month' ? 'Next month' : 'Next week'} onClick={() => step(1)} />
            <Segmented
              label="View"
              value={view}
              onChange={(v) => go({ view: v, date: v === 'week' ? weekStart : anchor })}
              options={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }]}
            />
          </>
        }
      />
      {Object.keys(db.data.pieces).length === 0 && (
        <EmptyState action={<LinkButton size="sm" to="/ideas">Go to Ideas</LinkButton>}>
          Nothing scheduled yet. Posts, shoot days and edit days show up here once you make a piece from an idea.
        </EmptyState>
      )}
      <UnscheduledTray db={db.data} today={today} onSchedule={(id, date) => move({ kind: 'output', id }, date)} />
      {view === 'month' ? (
        <MonthGrid db={db.data} month={month} today={today} marks={marks} onMove={move} onOpen={open} />
      ) : (
        <WeekGrid db={db.data} weekStart={weekStart} today={today} marks={marks} onMove={move} onOpen={open} />
      )}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <FormatLegend note="Filled: a post. Outline: shoot, edit or deadline" />
        <Text variant="small" tone="muted">Times are reminders. CDE does not post for you yet.</Text>
      </div>
    </div>
  );
}
