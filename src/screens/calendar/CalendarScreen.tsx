import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { changedToday } from '../../domain/changes';
import { addDays } from '../../domain/dates';
import { useDb, useToday } from '../../hooks/useDb';
import { Button, EmptyState, FormatLegend, PageHeader, Segmented, Skeleton, Text } from '../../ui';
import { useMoveToDay } from '../shared/useMoves';
import { MonthGrid } from './MonthGrid';
import { UnscheduledTray } from './UnscheduledTray';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const shiftMonth = (m: string, n: number) => addDays(`${m}-15`, n * 30).slice(0, 7);

export function CalendarScreen() {
  const db = useDb();
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<'month' | 'week'>('month');
  const move = useMoveToDay(db.data);
  const month = /^\d{4}-\d{2}$/.test(params.get('month') ?? '') ? (params.get('month') as string) : today.slice(0, 7);
  const goTo = (m: string) => setParams((p) => {
    p.set('month', m);
    return p;
  });

  if (!db.data) return <Skeleton rows={10} label="Loading the calendar" />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={<>{MONTHS[Number(month.slice(5)) - 1]} <Text as="span" variant="page" tone="muted">{month.slice(0, 4)}</Text></>}
        actions={
          <>
            <Button icon={ChevronLeft} aria-label="Previous month" onClick={() => goTo(shiftMonth(month, -1))} />
            <Button onClick={() => goTo(today.slice(0, 7))}>Today</Button>
            <Button icon={ChevronRight} aria-label="Next month" onClick={() => goTo(shiftMonth(month, 1))} />
            <Segmented label="View" value={view} onChange={setView} options={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }]} />
          </>
        }
      />
      {view === 'week' ? (
        <EmptyState>The week view is coming later. The month view has every post, shoot and edit day for now.</EmptyState>
      ) : (
        <>
          <UnscheduledTray db={db.data} today={today} onSchedule={(id, date) => move({ kind: 'output', id }, date)} />
          <MonthGrid db={db.data} month={month} today={today} marks={changedToday(db.data, today)} onMove={move} />
        </>
      )}
      <div className="flex flex-col gap-4">
        <FormatLegend note="Filled: a post, one per platform. Outline: shoot, edit or target" />
        <Text variant="small" tone="muted">Times are reminders. CDE does not post for you yet.</Text>
      </div>
    </div>
  );
}
