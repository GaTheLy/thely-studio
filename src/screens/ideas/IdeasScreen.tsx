import { useEffect, useRef, useState } from 'react';
import { insights } from '../../domain/insights';
import { useAddPlanSlot, useAgentState, useDb, useSendMessage, useThread, useToday } from '../../hooks/useDb';
import { Button, Composer, PageHeader, Skeleton, Text } from '../../ui';
import { FindsSection } from './FindsSection';
import { IdeasThread } from './IdeasThread';
import { InboxSheet, PastSessionsSheet, WorkingSheet } from './IdeasSheets';
import { PlanTray } from './PlanTray';

const STARTERS = ['What should I post next week?', 'Plan a week from my inbox'];

/** Ideas decides what: finds, a chat with the agent, research, and the plan tray. */
export function IdeasScreen() {
  const db = useDb();
  const today = useToday();
  const send = useSendMessage();
  const thread = useThread('ideas');
  const state = useAgentState('ideas');
  const addSlot = useAddPlanSlot();
  const [sheet, setSheet] = useState<'inbox' | 'pick' | 'past' | 'working' | null>(null);
  const [seed, setSeed] = useState({ text: '', key: 0 });
  const [dismissed, setDismissed] = useState<string>();
  const root = useRef<HTMLDivElement>(null);
  const footer = useRef<HTMLDivElement>(null);
  // New messages scroll into view above the sticky tray and composer, not behind them.
  useEffect(() => {
    const el = footer.current;
    if (!el) return;
    const ro = new ResizeObserver(() => root.current?.style.setProperty('--footer-h', `${el.offsetHeight + 16}px`));
    ro.observe(el);
    return () => ro.disconnect();
  });

  if (!db.data) return <Skeleton rows={8} label="Loading Ideas" />;
  const data = db.data;
  const say = (text: string) => send.mutate({ thread: 'ideas', text });
  const talk = (title: string) => {
    setSheet(null);
    say(`Tell me about "${title}"`);
  };

  const inbox = Object.values(data.finds).filter((f) => f.kind === 'find').length;
  const newToday = Object.values(data.finds).filter((f) => f.kind === 'find' && f.savedAt.startsWith(today)).length;
  const draft = Object.values(data.plans).filter((p) => p.status === 'draft').pop();
  const queued = Object.values(data.changes).filter((c) => c.tool === 'queue_plan' && !c.undone && c.at.startsWith(today)).pop();
  const queuedPlan = queued?.target ? data.plans[queued.target.id] : undefined;
  const trayPlan = draft ?? (queuedPlan && queued?.id !== dismissed ? queuedPlan : undefined);
  const working = insights(data, today).length > 0;
  const empty = (thread.data?.length ?? 0) === 0;

  return (
    <div ref={root} className="mx-auto flex min-h-full max-w-ideas flex-col gap-8">
      <PageHeader
        title="Ideas"
        actions={
          <>
            <Button onClick={() => setSheet('inbox')}>Inbox <Text as="span" variant="caption" tone="muted" mono>{inbox}</Text></Button>
            <Button variant="ghost" onClick={() => setSheet('past')}>Past sessions</Button>
          </>
        }
      />
      <FindsSection db={data} today={today} onTalk={talk} />
      {working && (
        <div className="-mt-4">
          <Button size="sm" variant="ghost" onClick={() => setSheet('working')}>What's working lately</Button>
        </div>
      )}

      <IdeasThread db={data} today={today} onSend={say} />

      <div ref={footer} className="sticky bottom-0 mt-auto flex flex-col gap-3 bg-bg pt-2">
        {trayPlan && (
          <PlanTray db={data} plan={trayPlan} queued={draft ? undefined : queued} onPickFromInbox={() => setSheet('pick')} onDismiss={() => setDismissed(queued?.id)} />
        )}
        {empty && (
          <div className="flex flex-wrap gap-2">
            {STARTERS.map((s) => <Button key={s} size="sm" onClick={() => say(s)}>{s}</Button>)}
            <Button size="sm" onClick={() => setSeed({ text: 'Research: ', key: seed.key + 1 })}>Research: a question</Button>
          </div>
        )}
        <Composer
          key={seed.key}
          initialText={seed.text}
          disabled={state.data === 'working'}
          context={`Context: ${newToday} new finds, your inbox${draft ? ' and your draft plan' : ''}`}
          onSend={say}
        />
      </div>

      <InboxSheet db={data} open={sheet === 'inbox'} onClose={() => setSheet(null)} onTalk={talk} />
      <InboxSheet
        db={data}
        open={sheet === 'pick'}
        onClose={() => setSheet(null)}
        onTalk={talk}
        onAdd={(findId) => {
          const f = data.finds[findId];
          if (draft && f) addSlot.mutate({ planId: draft.id, slot: { title: f.title, format: 'article', findIds: [findId] } });
          setSheet(null);
        }}
      />
      <PastSessionsSheet db={data} open={sheet === 'past'} onClose={() => setSheet(null)} />
      <WorkingSheet db={data} today={today} open={sheet === 'working'} onClose={() => setSheet(null)} />
    </div>
  );
}
