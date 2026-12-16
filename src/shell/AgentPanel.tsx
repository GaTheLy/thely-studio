import { Check, ChevronDown, History, PanelRightClose, SquarePen, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { listScopeSessions } from '../domain/chatSessions';
import { fmtDay } from '../domain/dates';
import type { AgentProviderId } from '../domain/types';
import { AGENT_PROVIDERS } from '../domain/workspace';
import { useAgentState, useAgentStatus, useDb, useDeleteThread, useToday, useUpdateSettings } from '../hooks/useDb';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  ProviderIcon,
  Tabs,
  Tooltip,
} from '../ui';
import { setActiveSessionThread, startNewSession } from './agent/activeSession';
import { TerminalLog } from './agent/TerminalLog';
import { ThreadView } from './agent/ThreadView';
import { useThreadContext } from './agent/useThreadContext';

export function AgentPanel({ onClose }: { onClose: () => void }) {
  const db = useDb();
  const { thread, context, scope } = useThreadContext(db.data);
  const today = useToday();
  const state = useAgentState(thread);
  const agentStatus = useAgentStatus();
  const updateSettings = useUpdateSettings();
  const deleteThread = useDeleteThread();
  const [view, setView] = useState<'chat' | 'terminal'>('chat');
  const working = state.data === 'working';
  const terminalOn = !!db.data?.settings.advanced.showTerminal;
  const activeProvider: AgentProviderId = db.data?.settings.agent.provider ?? 'claude';
  const activeInfo = AGENT_PROVIDERS.find((p) => p.id === activeProvider) ?? AGENT_PROVIDERS[0];

  const sessions = useMemo(
    () => (scope && db.data ? listScopeSessions(db.data.messages, scope) : []),
    [db.data, scope],
  );
  const activeSession = sessions.find((s) => s.thread === thread);
  const currentHasMessages = Boolean(activeSession && activeSession.messageCount > 0);

  const switchProvider = (next: AgentProviderId) => {
    const current = db.data?.settings.agent;
    if (!current || next === activeProvider) return;
    updateSettings.mutate(
      { agent: { ...current, provider: next } },
      { onSuccess: () => void agentStatus.refetch() },
    );
  };

  const handleNewChat = () => {
    if (!scope) return;
    startNewSession(scope);
  };

  const handleDeleteSession = (targetThread: string) => {
    if (!scope) return;
    deleteThread.mutate(targetThread, {
      onSuccess: () => {
        if (targetThread === thread) {
          const remaining = sessions.filter((s) => s.thread !== targetThread);
          if (remaining[0]) setActiveSessionThread(scope, remaining[0].thread);
          else startNewSession(scope);
        }
      },
    });
  };

  return (
    <aside aria-label="Agent" className="flex h-full min-w-0 flex-1 flex-col border-l border-line bg-surface">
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

        <div className="ml-auto flex items-center gap-0.5 self-center">
          {scope && (
            <Tooltip content="New chat" side="bottom">
              <Button
                variant="ghost"
                size="sm"
                icon={SquarePen}
                aria-label="New chat"
                disabled={working || !currentHasMessages}
                onClick={handleNewChat}
              />
            </Tooltip>
          )}
          <Tooltip content="Hide agent panel" side="left">
            <Button variant="ghost" size="sm" icon={PanelRightClose} aria-label="Hide agent panel" onClick={onClose} />
          </Tooltip>
        </div>
      </header>

      {/* Multi-session switcher bar on Ideas and Board/Calendar */}
      {scope && (
        <div className="flex items-center justify-between gap-2 border-b border-line bg-bg/50 px-3 py-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Switch chat session"
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-control px-1.5 py-1 text-left text-caption text-ink-2 transition-colors hover:bg-hover hover:text-ink"
              >
                <History size={13} strokeWidth={1.75} className="shrink-0 text-ink-3" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-medium text-ink">
                  {activeSession ? activeSession.title : 'New chat'}
                </span>
                {sessions.length > 0 && (
                  <span className="shrink-0 font-mono text-micro tabular-nums text-ink-4">
                    {sessions.length}
                  </span>
                )}
                <ChevronDown size={12} strokeWidth={1.75} className="shrink-0 text-ink-3" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={handleNewChat} disabled={!currentHasMessages}>
                <span className="flex items-center gap-2 font-medium text-cta">
                  <SquarePen size={13} strokeWidth={2} aria-hidden />
                  <span>New {scope === 'ideas' ? 'Ideas' : 'Board & Calendar'} chat</span>
                </span>
              </DropdownMenuItem>
              {sessions.length > 0 && <DropdownMenuSeparator />}
              {sessions.length === 0 ? (
                <div className="px-2.5 py-2 text-caption text-ink-3">No past chats yet.</div>
              ) : (
                sessions.map((s) => {
                  const isCurrent = s.thread === thread;
                  const dateTag = s.updatedAt ? fmtDay(s.updatedAt.slice(0, 10)) : '';
                  return (
                    <DropdownMenuItem
                      key={s.thread}
                      onSelect={() => setActiveSessionThread(scope, s.thread)}
                    >
                      <div className="flex w-64 items-center gap-2">
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate text-small font-medium text-ink">{s.title}</span>
                          <span className="font-mono text-micro text-ink-3">
                            {dateTag}{dateTag ? ' · ' : ''}{s.messageCount} {s.messageCount === 1 ? 'msg' : 'msgs'}
                          </span>
                        </div>
                        {isCurrent && <Check size={13} strokeWidth={2} className="shrink-0 text-cta" aria-hidden />}
                        <button
                          type="button"
                          aria-label={`Delete chat "${s.title}"`}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleDeleteSession(s.thread);
                          }}
                          className="cursor-pointer rounded-chip p-1 text-ink-4 transition-colors hover:bg-hover hover:text-danger"
                        >
                          <Trash2 size={12} aria-hidden />
                        </button>
                      </div>
                    </DropdownMenuItem>
                  );
                })
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {terminalOn && (
        <div className="px-4">
          <Tabs label="Agent views" value={view} onChange={(v) => setView(v as 'chat' | 'terminal')} items={[{ id: 'chat', label: 'Chat' }, { id: 'terminal', label: 'Terminal' }]} />
        </div>
      )}
      <ThreadView thread={thread} context={context} body={terminalOn && view === 'terminal' && db.data ? <TerminalLog db={db.data} today={today} /> : undefined} />
    </aside>
  );
}
