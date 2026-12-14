import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { PLATFORM_NAMES } from '../domain/board';
import { WORK_NAMES } from '../domain/calendar';
import { datePart, fmtDay, timePart } from '../domain/dates';
import { daySchedule, needsYou, recentThreads, reminders, threadPath, type NeedsYou } from '../domain/phone';
import { useDb, useToday, useToggleTask } from '../hooks/useDb';
import { Button, Card, Checkbox, EmptyState, LoadError, Section, Skeleton, Text } from '../ui';
import { Reminder } from './Reminder';

const ROW = 'flex min-h-11 w-full items-center gap-3 rounded-control text-left hover:bg-hover';
const needUrl = (n: NeedsYou) => (n.kind === 'choice' ? `${threadPath(n.thread)}#${n.messageId}` : `/m/pieces/${n.pieceId}`);
const when = (at: string) => `${fmtDay(datePart(at))} · ${timePart(at)}`;

/** Today: what needs you, the day's schedule, the week's post reminders, and where you left off. */
export function TodayScreen() {
  const db = useDb();
  const today = useToday();
  const toggle = useToggleTask();
  // Past three, the rest of what needs you opens in the card itself: slips aren't in the Agent tab.
  const [all, setAll] = useState(false);
  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={5} label="Loading" />;
  const data = db.data;
  const needs = needsYou(data, today);
  const day = daySchedule(data, today);
  const r = reminders(data, today);
  const recent = recentThreads(data);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-baseline justify-between">
        <Text as="h1" variant="section">Today</Text>
        <Text variant="caption" tone="muted" mono>{fmtDay(today, true)}</Text>
      </div>

      {needs.length > 0 && (
        <Card>
          <div className="flex flex-col gap-1">
            <Text variant="card">{needs.length} {needs.length === 1 ? 'thing needs' : 'things need'} you</Text>
            <ul className="flex flex-col">
              {(all ? needs : needs.slice(0, 3)).map((n) => (
                <li key={n.kind === 'choice' ? n.messageId : n.slipId}>
                  <Link to={needUrl(n)} className={ROW}>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <Text as="span" variant="small">{n.text}</Text>
                      <Text as="span" variant="caption" tone="muted">{n.title}</Text>
                    </span>
                    <ChevronRight size={20} strokeWidth={1.75} className="text-ink-3" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            {needs.length > 3 && <div><Button variant="ghost" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `See all ${needs.length}`}</Button></div>}
          </div>
        </Card>
      )}

      <Section title="Schedule">
        {day.items.length === 0 && day.tasks.length === 0 ? <EmptyState>{day.dayOff ? "Day off. Nothing's planned." : 'Nothing planned today.'}</EmptyState> : (
          <>
            {day.dayOff && <Text variant="caption" tone="muted">Day off</Text>}
            <ul className="flex flex-col gap-1">
              {day.items.map((i) => {
                const time = <Text as="span" variant="caption" tone="muted" mono>{i.time ?? 'Any time'}</Text>;
                if (i.kind === 'post') {
                  const output = data.outputs[i.id];
                  return (
                    <li key={i.id}>
                      <details className="group">
                        <summary className={`${ROW} cursor-pointer`}>
                          {time}
                          <span className="min-w-0 flex-1"><Text as="span" variant="small">Post to {PLATFORM_NAMES[i.platform]} · {i.title}</Text></span>
                          <ChevronDown size={20} strokeWidth={1.75} className="text-ink-3 group-open:rotate-180" aria-hidden />
                        </summary>
                        {output && <div className="pt-2"><Reminder db={data} output={output} /></div>}
                      </details>
                    </li>
                  );
                }
                const label = <>{time}<Text as="span" variant="small">{WORK_NAMES[i.work]}{i.label ? ` · ${i.label}` : ''} · {i.title}</Text></>;
                return <li key={i.id}>{i.work === 'shoot' ? <Link to={`/m/shoot/${i.pieceId}`} className={ROW}>{label}</Link> : <Link to={`/m/pieces/${i.pieceId}`} className={ROW}>{label}</Link>}</li>;
              })}
              {day.tasks.map((t) => (
                <li key={t.id} className="flex min-h-11 items-center">
                  <Checkbox label={t.title} checked={t.done} disabled={toggle.isPending && toggle.variables === t.id} onChange={() => toggle.mutate(t.id)} />
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>

      <Section title="Coming up">
        {r.upcoming.length === 0
          ? <EmptyState size="sm">No reminders in the next seven days. They're set from a piece's Publish kit on your Mac.</EmptyState>
          : r.upcoming.map((o) => <Reminder key={o.id} db={data} output={o} />)}
        {r.unset > 0 && <Text variant="caption" tone="muted">{r.unset} more {r.unset === 1 ? 'post this week has' : 'posts this week have'} no reminder yet. Set them from the piece's Publish kit on your Mac.</Text>}
      </Section>

      <Section title="Pick up where you left off">
        {recent.length === 0 ? <EmptyState size="sm">Chats with the agent show up here.</EmptyState> : (
          <ul className="flex flex-col">
            {recent.map((t) => (
              <li key={t.thread}>
                <Link to={threadPath(t.thread)} className={ROW}>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <Text as="span" variant="small">Chat: {t.title}</Text>
                    <Text as="span" variant="caption" tone="muted" mono>{when(t.last.at)}</Text>
                  </span>
                  <ChevronRight size={20} strokeWidth={1.75} className="text-ink-3" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
