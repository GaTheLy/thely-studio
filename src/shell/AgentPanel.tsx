import { PanelRightClose } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fmtDay, timePart } from '../domain/dates';
import { useAgentState, useChooseOption, useDb, useResearchProgress, useSendMessage, useStopAgent, useThread, useToday, useUndoChange } from '../hooks/useDb';
import { Banner, Button, Composer, EmptyState, Message, MessageTime, Receipt, ReceiptList, Skeleton, Tabs, Text } from '../ui';
import { BriefCard } from './agent/BriefCard';
import { TerminalLog } from './agent/TerminalLog';
import { OverloadChoice } from './agent/OverloadChoice';
import { ProposalCard } from './agent/ProposalCard';
import { ResearchCard } from './agent/ResearchCard';
import { useThreadContext } from './agent/useThreadContext';
import { useChangeLink } from './useChangeLink';

const EMPTY: Record<string, string> = {
  ideas: 'Ask for ideas from this morning\'s finds, "Research: a question", or "Fill my week".',
  idea: 'Ask me to research this idea: sources, a reading list and what to get first. The writing happens on its pieces.',
  photo: 'Ask me to draft the caption. It goes on the post, where you can edit it.',
  piece: 'Ask me for a first draft, to tighten the script, give you three hooks, read it without changing anything, make a shot list from your filming notes, draft captions or suggest thumbnails.',
  board: 'Ask the agent to move a post. Name the piece and the day, for example "Move the desk tour to Friday".',
};

export function AgentPanel({ onClose }: { onClose: () => void }) {
  const db = useDb();
  const { thread, context } = useThreadContext(db.data);
  const today = useToday();
  const messages = useThread(thread);
  const state = useAgentState(thread);
  const progress = useResearchProgress(thread);
  const send = useSendMessage();
  const undo = useUndoChange();
  const choose = useChooseOption();
  const stop = useStopAgent();
  const link = useChangeLink();
  const [error, setError] = useState<string>();
  const [view, setView] = useState<'chat' | 'terminal'>('chat');
  const end = useRef<HTMLDivElement>(null);
  const last = messages.data?.at(-1);
  const working = state.data === 'working';

  // New or growing messages scroll into view, unless a caret asked for a specific receipt.
  useEffect(() => {
    if (!link.selected) end.current?.scrollIntoView({ block: 'end' });
  }, [last?.id, last?.text, progress.data?.pagesRead, link.selected]);

  const list = messages.data ?? [];
  const terminalOn = !!db.data?.settings.advanced.showTerminal;
  return (
    <aside aria-label="Agent" className="flex w-agent shrink-0 flex-col border-l border-line bg-surface">
      <header className="flex items-baseline gap-2 border-b border-line py-3 pr-2 pl-4">
        <h2 className="text-section text-ink">Agent</h2>
        <span className="font-mono text-caption text-ink-3" aria-live="polite">Claude Code · {working ? 'working…' : 'idle'}</span>
        <span className="ml-auto self-center">
          <Button variant="ghost" size="sm" icon={PanelRightClose} aria-label="Hide agent panel" onClick={onClose} />
        </span>
      </header>

      {terminalOn && (
        <div className="px-4">
          <Tabs label="Agent views" value={view} onChange={(v) => setView(v as 'chat' | 'terminal')} items={[{ id: 'chat', label: 'Chat' }, { id: 'terminal', label: 'Terminal' }]} />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto p-4">
        {terminalOn && view === 'terminal' && db.data ? <TerminalLog db={db.data} today={today} /> : (<>
        {!messages.data || !db.data ? (
          <Skeleton rows={4} label="Loading the conversation" />
        ) : list.length === 0 && !progress.data ? (
          <EmptyState>{(db.data.pieces[thread.slice(6)]?.format === 'photo' ? EMPTY.photo : EMPTY[thread.split(':')[0] ?? 'board']) ?? EMPTY.board}</EmptyState>
        ) : (
          list.map((m, i) => {
            const data = db.data;
            const changes = m.changeIds.flatMap((id) => data.changes[id] ?? []);
            const briefs = (m.attachments ?? []).flatMap((a) => (a.kind === 'brief' && data.finds[a.id] ? [data.finds[a.id]] : []));
            const newDay = i === 0 || list[i - 1]?.at.slice(0, 10) !== m.at.slice(0, 10);
            return (
              <div key={m.id} className="flex flex-col gap-5">
                {newDay && <MessageTime>{`${m.at.startsWith(today) ? 'Today' : fmtDay(m.at.slice(0, 10))}, ${timePart(m.at)}`}</MessageTime>}
                <Message
                  role={m.role}
                  after={
                    (changes.length > 0 || briefs.length > 0 || m.choice) && (
                      <>
                        {briefs.map((b) => b && <BriefCard key={b.id} brief={b} onPlan={thread === 'ideas' ? () => send.mutate({ thread, text: 'Fill my week around this brief' }) : undefined} />)}
                        {m.choice?.kind === 'overload' && <OverloadChoice choice={m.choice} weeklyHours={data.settings.weeklyHours} busy={choose.isPending || working} onChoose={(optionId) => choose.mutate({ messageId: m.id, optionId }, { onError: (e) => setError(e.message) })} />}
                        {m.choice?.kind === 'proposal' && <ProposalCard thread={thread} messageId={m.id} choice={m.choice} weeklyHours={data.settings.weeklyHours} busy={choose.isPending || working} onChoose={(optionId) => choose.mutate({ messageId: m.id, optionId }, { onError: (e) => setError(e.message) })} />}
                        {changes.length > 0 && (
                          <ReceiptList>
                            {changes.map((c) => (
                              <Receipt
                                key={c.id}
                                id={`receipt-${c.id}`}
                                title={c.summary}
                                tool={c.tool}
                                detail={c.detail}
                                undone={c.undone}
                                selected={link.selected === c.id}
                                onOpen={() => link.open(c, data)}
                                onUndo={() => {
                                  setError(undefined);
                                  undo.mutate(c.id, { onError: (e) => setError(e.message) });
                                }}
                              />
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
          })
        )}
        {progress.data && <ResearchCard progress={progress.data} stopping={stop.isPending} onStop={() => stop.mutate(thread)} />}
        {working && !progress.data && <Text variant="small" tone="muted">The agent is working…</Text>}
        {error && <Banner>{error}</Banner>}
        </>)}
        <div ref={end} />
      </div>

      <div className="p-4">
        <Composer context={`Context: ${context}`} disabled={working} onSend={(text) => send.mutate({ thread, text })} />
      </div>
    </aside>
  );
}
