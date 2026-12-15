import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { datePart, fmtDay, timePart } from '../domain/dates';
import { agentThreads } from '../domain/phone';
import type { ChatMessage } from '../domain/types';
import { useDb, useToday } from '../hooks/useDb';
import { useSetMacAsleep } from '../hooks/usePhone';
import { Button, EmptyState, LinkButton, LoadError, Section, Skeleton, Text } from '../ui';

const ROW = 'flex min-h-11 w-full items-center gap-3 rounded-control py-1 text-left hover:bg-hover';
const threadUrl = (thread: string) => `/m/agent/${encodeURIComponent(thread)}`;

function ThreadRow({ to, title, last }: { to: string; title: string; last: ChatMessage }) {
  return (
    <li>
      <Link to={to} className={ROW}>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-baseline justify-between gap-2">
            <span className="min-w-0 truncate"><Text as="span" variant="small">{title}</Text></span>
            <span className="shrink-0"><Text as="span" variant="caption" tone="muted" mono>{`${fmtDay(datePart(last.at))} · ${timePart(last.at)}`}</Text></span>
          </span>
          <span className="truncate"><Text as="span" variant="caption" tone="muted">{last.text.split('\n')[0]}</Text></span>
        </span>
        <ChevronRight size={20} strokeWidth={1.75} className="text-ink-3" aria-hidden />
      </Link>
    </li>
  );
}

/** The Agent tab: the Mac's threads, the ones waiting on you first, and whether the Mac is awake to answer. */
export function AgentScreen() {
  const db = useDb();
  const today = useToday();
  const sleep = useSetMacAsleep();
  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={5} label="Loading" />;
  const asleep = !!db.data.meta.macAsleep;
  const { waiting, recent } = agentThreads(db.data, today);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Text as="h1" variant="section">Agent</Text>
          <LinkButton to="?add=chat" variant="primary" size="lg">New chat</LinkButton>
        </div>
        <Text variant="small" tone="secondary">{asleep ? 'Mac asleep' : 'Mac awake'}</Text>
        {/* Demo state in the mock db, shown only in dev mode. */}
        {import.meta.env.DEV && (
          <div><Button size="lg" onClick={() => sleep.mutate(!asleep)}>{asleep ? 'Demo: wake your Mac' : 'Demo: put your Mac to sleep'}</Button></div>
        )}
      </div>

      {waiting.length === 0 && recent.length === 0 ? (
        <EmptyState>No conversations yet. Start one with New chat, or from an idea or a piece.</EmptyState>
      ) : (
        <>
          {waiting.length > 0 && (
            <Section title="Waiting on you">
              <ul className="flex flex-col">{waiting.map((t) => <ThreadRow key={t.thread} to={`${threadUrl(t.thread)}#${t.messageId}`} title={t.title} last={t.last} />)}</ul>
            </Section>
          )}
          {recent.length > 0 && (
            <Section title="Recent">
              <ul className="flex flex-col">{recent.map((t) => <ThreadRow key={t.thread} to={threadUrl(t.thread)} title={t.title} last={t.last} />)}</ul>
            </Section>
          )}
        </>
      )}
    </div>
  );
}
