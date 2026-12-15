import { Check, ChevronDown, PanelRightClose } from 'lucide-react';
import { useState } from 'react';
import type { AgentProviderId } from '../domain/types';
import { AGENT_PROVIDERS } from '../domain/workspace';
import { useAgentState, useAgentStatus, useDb, useToday, useUpdateSettings } from '../hooks/useDb';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ProviderIcon,
  Tabs,
  Tooltip,
} from '../ui';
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
  const activeInfo = AGENT_PROVIDERS.find((p) => p.id === activeProvider) ?? AGENT_PROVIDERS[0];

  const switchProvider = (next: AgentProviderId) => {
    const current = db.data?.settings.agent;
    if (!current || next === activeProvider) return;
    updateSettings.mutate(
      { agent: { ...current, provider: next } },
      { onSuccess: () => void agentStatus.refetch() },
    );
  };

  return (
    <aside aria-label="Agent" className="flex h-full w-agent shrink-0 flex-col border-l border-line bg-surface">
      <header className="flex items-center gap-2 border-b border-line py-2 pr-2 pl-4">
        <h2 className="text-section tracking-tight text-ink">Agent</h2>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              disabled={working || !db.data}
              aria-label="Choose AI provider"
              className="pressable inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-chip bg-raised px-2 text-caption font-medium text-ink shadow-ring hover:bg-hover disabled:pointer-events-none disabled:opacity-50"
            >
              <ProviderIcon provider={activeProvider} size={13} />
              <span>{activeInfo?.shortLabel ?? 'Claude'}</span>
              <ChevronDown size={12} strokeWidth={1.75} className="text-ink-3" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {AGENT_PROVIDERS.map((p) => (
              <DropdownMenuItem key={p.id} onSelect={() => switchProvider(p.id)}>
                <span className="flex items-center gap-2">
                  <ProviderIcon provider={p.id} size={14} />
                  <span className="flex-1">{p.shortLabel}</span>
                  {p.id === activeProvider && <Check size={13} strokeWidth={2} className="text-cta" aria-hidden />}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <span className="inline-flex items-center gap-1.5 font-mono text-micro tabular-nums text-ink-3" aria-live="polite">
          <span className={`size-1.5 rounded-full ${working ? 'animate-pulse bg-cta' : 'bg-ink-4'}`} aria-hidden />
          {working ? 'working' : 'idle'}
        </span>

        <span className="ml-auto self-center">
          <Tooltip content="Hide agent panel" side="left">
            <Button variant="ghost" size="sm" icon={PanelRightClose} aria-label="Hide agent panel" onClick={onClose} />
          </Tooltip>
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
