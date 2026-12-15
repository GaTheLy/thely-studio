import { PanelRightClose } from 'lucide-react';
import { useState } from 'react';
import type { AgentProviderId } from '../domain/types';
import { AGENT_PROVIDERS } from '../domain/workspace';
import { useAgentState, useAgentStatus, useDb, useToday, useUpdateSettings } from '../hooks/useDb';
import { Button, Select, Tabs } from '../ui';
import { TerminalLog } from './agent/TerminalLog';
import { ThreadView } from './agent/ThreadView';
import { useThreadContext } from './agent/useThreadContext';

export function AgentPanel({ onClose }: { onClose: () => void }) {
  const db = useDb();
  const { thread, context } = useThreadContext(db.data);
  const today = useToday();
  const state = useAgentState(thread);
  const agentStatus = useAgentStatus();
  const updateSettings = useUpdateSettings();
  const [view, setView] = useState<'chat' | 'terminal'>('chat');
  const working = state.data === 'working';
  const terminalOn = !!db.data?.settings.advanced.showTerminal;
  const activeProvider: AgentProviderId = db.data?.settings.agent.provider ?? 'claude';

  const switchProvider = (next: AgentProviderId) => {
    const current = db.data?.settings.agent;
    if (!current || next === activeProvider) return;
    updateSettings.mutate(
      { agent: { ...current, provider: next } },
      { onSuccess: () => void agentStatus.refetch() },
    );
  };

  return (
    <aside aria-label="Agent" className="flex w-agent shrink-0 flex-col border-l border-line bg-surface">
      <header className="flex items-center gap-2 border-b border-line py-2 pr-2 pl-4">
        <h2 className="text-section text-ink">Agent</h2>
        <div className="min-w-0">
          <Select
            aria-label="AI provider"
            value={activeProvider}
            disabled={working || !db.data}
            onChange={(e) => switchProvider(e.target.value as AgentProviderId)}
          >
            {AGENT_PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>{p.shortLabel}</option>
            ))}
          </Select>
        </div>
        <span className="font-mono text-caption text-ink-3" aria-live="polite">{working ? 'working…' : 'idle'}</span>
        <span className="ml-auto self-center">
          <Button variant="ghost" size="sm" icon={PanelRightClose} aria-label="Hide agent panel" onClick={onClose} />
        </span>
      </header>

      {terminalOn && (
        <div className="px-4">
          <Tabs label="Agent views" value={view} onChange={(v) => setView(v as 'chat' | 'terminal')} items={[{ id: 'chat', label: 'Chat' }, { id: 'terminal', label: 'Terminal' }]} />
        </div>
      )}
      <ThreadView thread={thread} context={context} body={terminalOn && view === 'terminal' && db.data ? <TerminalLog db={db.data} today={today} /> : undefined} />
    </aside>
  );
}
