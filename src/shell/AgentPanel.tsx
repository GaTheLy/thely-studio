import { PanelRightClose } from 'lucide-react';
import { useState } from 'react';
import { useAgentState, useDb, useToday } from '../hooks/useDb';
import { Button, Tabs } from '../ui';
import { TerminalLog } from './agent/TerminalLog';
import { ThreadView } from './agent/ThreadView';
import { useThreadContext } from './agent/useThreadContext';

export function AgentPanel({ onClose }: { onClose: () => void }) {
  const db = useDb();
  const { thread, context } = useThreadContext(db.data);
  const today = useToday();
  const state = useAgentState(thread);
  const [view, setView] = useState<'chat' | 'terminal'>('chat');
  const working = state.data === 'working';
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
      {terminalOn && view === 'terminal' && db.data ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4"><TerminalLog db={db.data} today={today} /></div>
      ) : (
        <ThreadView thread={thread} context={context} />
      )}
    </aside>
  );
}
