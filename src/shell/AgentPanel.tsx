import { EmptyState } from '../ui/EmptyState';

export function AgentPanel() {
  return (
    <aside aria-label="Agent" className="flex w-agent shrink-0 flex-col border-l border-line bg-surface">
      <header className="flex items-baseline justify-between px-4 py-3">
        <h2 className="text-card text-ink">Agent</h2>
        <span className="font-mono text-caption text-ink-3">Claude Code · idle</span>
      </header>
      <div className="p-4">
        <EmptyState>The agent's thread for this page appears here in M3.</EmptyState>
      </div>
    </aside>
  );
}
