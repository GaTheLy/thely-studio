import { useEffect, useRef, useState } from 'react';
import { fmtDay, timePart } from '../../domain/dates';
import type { Db, ISODate } from '../../domain/types';
import { useAgentState, useChooseOption, useResearchProgress, useStopAgent, useThread, useUndoChange } from '../../hooks/useDb';
import { Banner, Message, MessageTime, Receipt, ReceiptList, Text } from '../../ui';
import { BriefCard } from './BriefCard';
import { OverloadChoice } from './OverloadChoice';
import { ResearchCard } from './ResearchCard';

const THREAD = 'ideas';

/** The Ideas conversation: messages with receipts, briefs and choices, and live research. */
export function IdeasThread({ db, today, onSend }: { db: Db; today: ISODate; onSend: (text: string) => void }) {
  const messages = useThread(THREAD);
  const state = useAgentState(THREAD);
  const progress = useResearchProgress(THREAD);
  const stop = useStopAgent();
  const choose = useChooseOption();
  const undo = useUndoChange();
  const [error, setError] = useState<string>();
  const end = useRef<HTMLDivElement>(null);
  const last = messages.data?.at(-1);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [last?.id, last?.text, progress.data?.pagesRead]);

  const list = messages.data ?? [];
  return (
    <div className="flex flex-col gap-5" aria-live="polite">
      {list.map((m, i) => {
        const newDay = i === 0 || list[i - 1]?.at.slice(0, 10) !== m.at.slice(0, 10);
        const changes = m.changeIds.flatMap((id) => db.changes[id] ?? []);
        const briefs = (m.attachments ?? []).flatMap((a) => (a.kind === 'brief' && db.finds[a.id] ? [db.finds[a.id]] : []));
        return (
          <div key={m.id} className="flex flex-col gap-5">
            {newDay && <MessageTime>{`${m.at.startsWith(today) ? 'Today' : fmtDay(m.at.slice(0, 10))}, ${timePart(m.at)}`}</MessageTime>}
            <Message
              role={m.role}
              after={
                (changes.length > 0 || briefs.length > 0 || m.choice) && (
                  <>
                    {briefs.map((b) => b && <BriefCard key={b.id} brief={b} onPlan={() => onSend('Plan next week around this brief')} />)}
                    {m.choice && <OverloadChoice choice={m.choice} busy={choose.isPending || state.data === 'working'} onChoose={(optionId) => choose.mutate({ messageId: m.id, optionId })} />}
                    {changes.length > 0 && (
                      <ReceiptList>
                        {changes.map((c) => (
                          <Receipt key={c.id} title={c.summary} tool={c.tool} detail={c.detail} undone={c.undone} onUndo={() => undo.mutate(c.id, { onError: (e) => setError(e.message) })} />
                        ))}
                      </ReceiptList>
                    )}
                  </>
                )
              }
            >
              {m.text}
            </Message>
          </div>
        );
      })}
      {progress.data && <ResearchCard progress={progress.data} stopping={stop.isPending} onStop={() => stop.mutate(THREAD)} />}
      {state.data === 'working' && !progress.data && <Text variant="small" tone="muted">The agent is working…</Text>}
      {error && <Banner>{error}</Banner>}
      <div ref={end} style={{ scrollMarginBottom: 'var(--footer-h, 0px)' }} />
    </div>
  );
}
