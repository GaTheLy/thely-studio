import { RotateCw } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fmtDay, timePart } from '../../domain/dates';
import { useAgentActivity, useAgentState, useDb, useSendMessage, useStopAgent, useThread, useToday, useUndoChange } from '../../hooks/useDb';
import { useChooseOption, useResearchProgress } from '../../hooks/useIdeas';
import { Banner, Button, Composer, EmptyState, Message, MessageTime, Receipt, ReceiptList, Skeleton, Text, type Voice } from '../../ui';
import { useChangeLink } from '../useChangeLink';
import { BriefCard } from './BriefCard';
import { OverloadChoice } from './OverloadChoice';
import { PitchCard } from './PitchCard';
import { ProposalCard } from './ProposalCard';
import { ResearchCard } from './ResearchCard';

const EMPTY: Record<string, string> = {
  ideas: 'Ask for ideas from this morning\'s finds, "Research: a question", or "Fill my week".',
  idea: 'Ask me to research this idea: sources, a reading list and what to get first. The writing happens on its pieces.',
  photo: 'Ask me to draft the caption. It goes on the post, where you can edit it.',
  piece: 'Ask me for a first draft, to tighten the script, give you three hooks, read it without changing anything, make a shot list from your filming notes, draft captions or suggest thumbnails.',
  board: 'Ask the agent to move a post. Name the piece and the day, for example "Move the desk tour to Friday".',
};

/** The conversation for one thread: messages, research progress, errors and the composer. Fills its parent. `body` replaces the messages (the terminal log), keeping the composer. `voice` gives the composer a mic (the phone's). */
export function ThreadView({ thread, context, body, voice }: { thread: string; context: string; body?: ReactNode; voice?: Voice }) {
  const db = useDb();
  const today = useToday();
  const messages = useThread(thread);
  const state = useAgentState(thread);
  const activity = useAgentActivity(thread);
  const progress = useResearchProgress(thread);
  const send = useSendMessage();
  const undo = useUndoChange();
  const choose = useChooseOption();
  const stop = useStopAgent();
  const link = useChangeLink();
  const [error, setError] = useState<string>();
  const end = useRef<HTMLDivElement>(null);
  const last = messages.data?.at(-1);
  const working = state.data === 'working';

  // New or growing messages scroll into view, unless a caret asked for a specific receipt.
  useEffect(() => {
    if (!link.selected) end.current?.scrollIntoView({ block: 'end' });
  }, [last?.id, last?.text, progress.data?.pagesRead, link.selected]);

  const list = messages.data ?? [];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto p-4">
        {body ?? (<>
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
            const prevUser = list[i - 1]?.role === 'user' ? list[i - 1]?.text : undefined;
            const retryPrompt =
              i === list.length - 1 && m.role === 'agent'
                ? m.failedPrompt ?? (/^Error:/i.test(m.text.trim()) || m.text.trim() === 'No reply received.' ? prevUser : undefined)
                : undefined;
            return (
              <div key={m.id} id={m.id} className="flex flex-col gap-5">
                {newDay && <MessageTime>{`${m.at.startsWith(today) ? 'Today' : fmtDay(m.at.slice(0, 10))}, ${timePart(m.at)}`}</MessageTime>}
                <Message
                  role={m.role}
                  after={
                    (changes.length > 0 || briefs.length > 0 || m.choice || (m.pitches && m.pitches.length > 0) || retryPrompt || m.usage) && (
                      <>
                        {m.usage && (
                          <Text variant="caption" tone="faint" mono>
                            {m.usage.inputTokens.toLocaleString()} in · {m.usage.outputTokens.toLocaleString()} out tokens{m.usage.model ? ` · ${m.usage.model}` : ''}
                          </Text>
                        )}
                        {retryPrompt && (
                          <div>
                            <Button size="sm" icon={RotateCw} disabled={working} onClick={() => send.mutate({ thread, text: retryPrompt })}>
                              Retry
                            </Button>
                          </div>
                        )}
                        {briefs.map((b) => b && <BriefCard key={b.id} brief={b} onPlan={thread === 'ideas' ? () => send.mutate({ thread, text: 'Fill my week around this brief' }) : undefined} />)}
                        {m.choice?.kind === 'overload' && <OverloadChoice choice={m.choice} busy={choose.isPending || working} onChoose={(optionId) => choose.mutate({ messageId: m.id, optionId }, { onError: (e) => setError(e.message) })} />}
                        {m.choice?.kind === 'proposal' && <ProposalCard thread={thread} messageId={m.id} db={data} choice={m.choice} busy={choose.isPending || working} onChoose={(optionId) => choose.mutate({ messageId: m.id, optionId }, { onError: (e) => setError(e.message) })} />}
                        {m.pitches && m.pitches.length > 0 && (
                          <PitchCard
                            items={m.pitches}
                            db={data}
                            busy={working}
                            onTalk={(pitch) =>
                              send.mutate({
                                thread,
                                text: `Tell me more about "${pitch.title}" — what's the core angle and what should I research before deciding?`,
                              })
                            }
                          />
                        )}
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
                {m.waiting && <div className="self-end"><Text variant="caption" tone="muted">Waiting for your Mac</Text></div>}
              </div>
            );
          })
        )}
        {progress.data && <ResearchCard progress={progress.data} stopping={stop.isPending} onStop={() => stop.mutate(thread)} />}
        {working && !progress.data && (
          <div role="status" aria-live="polite" className="flex items-center justify-between gap-3 rounded-card border border-line bg-raised px-3 py-2">
            <span className="flex min-w-0 items-center gap-2">
              <span className="size-2 shrink-0 animate-pulse rounded-full bg-ink-3" aria-hidden />
              <Text variant="small" tone="secondary">{activity.data?.label ?? 'Thinking…'}</Text>
            </span>
            <Button size="sm" variant="ghost" disabled={stop.isPending} onClick={() => stop.mutate(thread)}>Stop</Button>
          </div>
        )}
        {error && <Banner>{error}</Banner>}
        </>)}
        <div ref={end} />
      </div>

      <div className="p-4">
        <Composer context={`Context: ${context}`} disabled={working || !messages.data} voice={voice} onSend={(text) => send.mutate({ thread, text })} />
      </div>
    </div>
  );
}
