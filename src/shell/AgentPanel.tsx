import { useEffect, useRef, useState } from 'react';
import { useMatches } from 'react-router';
import { useAgentState, useDb, useSendMessage, useThread, useUndoChange } from '../hooks/useDb';
import { Banner, Composer, EmptyState, Message, Receipt, ReceiptList, Skeleton, Text } from '../ui';
import { useChangeLink } from './useChangeLink';

/** Which conversation this page has: each piece its own, the board and calendar share one. */
function useThreadId() {
  const pieceId = useMatches().find((m) => m.pathname.startsWith('/pieces/'))?.params.id;
  return pieceId ? `piece:${pieceId}` : 'board';
}

export function AgentPanel() {
  const thread = useThreadId();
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

  const pieceTitle = thread.startsWith('piece:') ? db.data?.pieces[thread.slice(6)]?.title : undefined;
  const working = state.data === 'working';

  return (
    <aside aria-label="Agent" className="flex w-agent shrink-0 flex-col border-l border-line bg-surface">
      <header className="flex items-baseline justify-between px-4 py-3">
        <h2 className="text-card text-ink">Agent</h2>
        <span className="font-mono text-caption text-ink-3" aria-live="polite">Claude Code · {working ? 'working…' : 'idle'}</span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto px-4 pb-4">
        {!messages.data || !db.data ? (
          <Skeleton rows={4} label="Loading the conversation" />
        ) : messages.data.length === 0 ? (
          <EmptyState>Ask the agent to move a post. Name the piece and the day, for example "Move the desk tour to Friday".</EmptyState>
        ) : (
          messages.data.map((m) => {
            const changes = m.changeIds.flatMap((id) => db.data.changes[id] ?? []);
            return (
              <Message
                key={m.id}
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
            );
          })
        )}
        {working && <Text variant="small" tone="muted">The agent is working…</Text>}
        {error && <Banner>{error}</Banner>}
        <div ref={end} />
      </div>

      <div className="border-t border-line p-3">
        <Composer
          placeholder="Ask the agent"
          context={pieceTitle ? `Context: ${pieceTitle}` : 'Context: board and calendar'}
          disabled={working}
          onSend={(text) => send.mutate({ thread, text })}
        />
      </div>
    </aside>
  );
}
