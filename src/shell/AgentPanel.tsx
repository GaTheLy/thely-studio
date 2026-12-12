import { PanelRightClose } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMatches, useSearchParams } from 'react-router';
import { fmtDay, timePart, weekStartOf } from '../domain/dates';
import { useAgentState, useDb, useSendMessage, useThread, useToday, useUndoChange } from '../hooks/useDb';
import { Button, Banner, Composer, EmptyState, Message, MessageTime, Receipt, ReceiptList, Skeleton, Text } from '../ui';
import { useChangeLink } from './useChangeLink';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Which conversation this page has (each piece its own; the board and calendar share one), and what it's looking at. */
function useThreadContext() {
  const matches = useMatches();
  const [params] = useSearchParams();
  const today = useToday();
  const pieceId = matches.find((m) => m.pathname.startsWith('/pieces/'))?.params.id;
  const onCalendar = matches.some((m) => m.pathname === '/calendar');
  const date = params.get('date') ?? `${params.get('month') ?? today.slice(0, 7)}-01`;
  const calendarPlace = params.get('view') === 'week' ? `week of ${fmtDay(weekStartOf(date), true)}` : (MONTHS[Number(date.slice(5, 7)) - 1] ?? 'calendar');
  return {
    thread: pieceId ? `piece:${pieceId}` : 'board',
    pieceId,
    place: onCalendar ? calendarPlace : 'board',
  };
}

/** "Today, 16:42" at the top and wherever the day changes. */
function dayLabel(at: string, today: string) {
  return `${at.startsWith(today) ? 'Today' : fmtDay(at.slice(0, 10))}, ${timePart(at)}`;
}

export function AgentPanel({ onClose }: { onClose: () => void }) {
  const { thread, pieceId, place } = useThreadContext();
  const today = useToday();
  const messages = useThread(thread);
  const db = useDb();
  const state = useAgentState(thread);
  const send = useSendMessage();
  const undo = useUndoChange();
  const link = useChangeLink();
  const [error, setError] = useState<string>();
  const end = useRef<HTMLDivElement>(null);
  const last = messages.data?.at(-1);
  // New or growing messages scroll into view, unless a caret asked for a specific receipt.
  useEffect(() => {
    if (!link.selected) end.current?.scrollIntoView({ block: 'end' });
  }, [last?.id, last?.text, link.selected]);

  const pieceTitle = pieceId ? db.data?.pieces[pieceId]?.title : undefined;
  const working = state.data === 'working';

  return (
    <aside aria-label="Agent" className="flex w-agent shrink-0 flex-col border-l border-line bg-surface">
      <header className="flex items-baseline gap-2 border-b border-line py-3 pr-2 pl-4">
        <h2 className="text-section text-ink">Agent</h2>
        <span className="font-mono text-caption text-ink-3" aria-live="polite">Claude Code · {working ? 'working…' : 'idle'}</span>
        <span className="ml-auto self-center">
          <Button variant="ghost" size="sm" icon={PanelRightClose} aria-label="Hide agent panel" onClick={onClose} />
        </span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto p-4">
        {!messages.data || !db.data ? (
          <Skeleton rows={4} label="Loading the conversation" />
        ) : messages.data.length === 0 ? (
          <EmptyState>Ask the agent to move a post. Name the piece and the day, for example "Move the desk tour to Friday".</EmptyState>
        ) : (
          messages.data.map((m, i) => {
            const changes = m.changeIds.flatMap((id) => db.data.changes[id] ?? []);
            const newDay = i === 0 || messages.data[i - 1]?.at.slice(0, 10) !== m.at.slice(0, 10);
            return (
              <div key={m.id} className="flex flex-col gap-5">
              {newDay && <MessageTime>{dayLabel(m.at, today)}</MessageTime>}
              <Message
                role={m.role}
                after={
                  changes.length > 0 && (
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
                          onOpen={() => link.open(c, db.data)}
                          onUndo={() => {
                            setError(undefined);
                            undo.mutate(c.id, { onError: (e) => setError(e.message) });
                          }}
                        />
                      ))}
                    </ReceiptList>
                  )
                }
              >
                {m.text}
              </Message>
              </div>
            );
          })
        )}
        {working && <Text variant="small" tone="muted">The agent is working…</Text>}
        {error && <Banner>{error}</Banner>}
        <div ref={end} />
      </div>

      <div className="p-4">
        <Composer
          context={`Context: ${pieceTitle ?? place}`}
          disabled={working}
          onSend={(text) => send.mutate({ thread, text })}
        />
      </div>
    </aside>
  );
}
