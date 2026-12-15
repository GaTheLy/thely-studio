import { useState } from 'react';
import { changesToday } from '../domain/changes';
import { timePart } from '../domain/dates';
import { AGENT_TOOLS, providerLabel } from '../domain/workspace';
import { useAgentStatus, useDb, useToday, useUndoChange } from '../hooks/useDb';
import { AgentCaret, Banner, EmptyState, Receipt, ReceiptList, Sheet } from '../ui';
import { useChangeLink } from './useChangeLink';

export function StatusBar() {
  const db = useDb();
  const agentStatus = useAgentStatus();
  const today = useToday();
  const undo = useUndoChange();
  const link = useChangeLink();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();

  const changes = db.data ? changesToday(db.data, today).reverse() : [];
  const latestFind = db.data && Object.values(db.data.finds).filter((f) => f.kind === 'find').map((f) => f.savedAt).filter((t) => t.startsWith(today)).sort().pop();
  const checkedToday = db.data?.meta.lastResearchCheck?.startsWith(today) ? db.data.meta.lastResearchCheck : undefined;
  const lastResearch = checkedToday ?? latestFind;
  const sync = db.data?.settings.phone.lastSync;

  const activeProvider = db.data?.settings.agent.provider ?? 'claude';
  const realStatus = agentStatus.data && agentStatus.data.provider === activeProvider ? agentStatus.data : undefined;
  const signedIn = realStatus ? realStatus.signedIn : db.data?.settings.agent.signedIn !== false;
  const providerName = providerLabel(activeProvider);
  const modeLabel =
    activeProvider === 'claude'
      ? db.data?.settings.agent.mode === 'api-key'
        ? 'API key'
        : 'your plan'
      : 'ready';

  return (
    <footer className="flex h-statusbar shrink-0 items-center gap-4 border-t border-line bg-raised px-3 font-mono text-caption text-ink-3">
      {!db.data ? <span aria-label="Loading">…</span> : (<>
      <span className="flex items-center gap-1.5 text-ink">
        <span className={`size-1.5 rounded-full ${!signedIn ? 'bg-ink-4' : 'bg-ok'}`} aria-hidden />
        {!signedIn ? `${providerName} · signed out` : `${providerName} · ${modeLabel}`}
      </span>
      {lastResearch && <span>Research checked {timePart(lastResearch)}</span>}
      {db.data?.settings.advanced.showToolCount && <span>{AGENT_TOOLS.length} tools</span>}
      <span className="flex-1" />
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1 rounded-tag px-1 text-ink hover:bg-hover">
        {changes.some((c) => !c.undone) && <AgentCaret />}
        {changes.length} agent {changes.length === 1 ? 'change' : 'changes'} today
      </button>
      <span>Saved on this Mac{sync ? ` · phone synced ${timePart(sync)}` : ''}</span>
      </>)}

      <Sheet open={open} onClose={() => setOpen(false)} title="Agent changes today">
        {error && <Banner>{error}</Banner>}
        {db.data && changes.length > 0 ? (
          <ReceiptList>
            {changes.map((c) => (
              <Receipt
                key={c.id}
                title={c.summary}
                tool={c.tool}
                detail={`${c.detail} · ${timePart(c.at)}`}
                undone={c.undone}
                onOpen={() => {
                  setOpen(false);
                  if (db.data) link.open(c, db.data);
                }}
                onUndo={() => {
                  setError(undefined);
                  undo.mutate(c.id, { onError: (e) => setError(e.message) });
                }}
              />
            ))}
          </ReceiptList>
        ) : (
          <EmptyState>Nothing yet today. Every change the agent makes shows up here with Undo.</EmptyState>
        )}
      </Sheet>
    </footer>
  );
}
