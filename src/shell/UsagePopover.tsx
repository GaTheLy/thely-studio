import { Popover as RadixPopover } from 'radix-ui';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { addDays, datePart, inRange } from '../domain/dates';
import type { AgentProviderId, Db, ISODate } from '../domain/types';
import { AGENT_PROVIDERS } from '../domain/workspace';
import { useAgentStatus, useUpdateSettings } from '../hooks/useDb';
import { ProviderIcon } from '../ui';
import { useToast } from './Toasts';

interface ProviderStats {
  todayTokens: number;
  todayTurns: number;
  weekTokens: number;
  weekTurns: number;
}

function emptyStats(): ProviderStats {
  return { todayTokens: 0, todayTurns: 0, weekTokens: 0, weekTurns: 0 };
}

export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function aggregateProviderUsage(db: Db, today: ISODate) {
  const weekStart = addDays(today, -6);
  const byProvider: Record<AgentProviderId, ProviderStats> = {
    claude: emptyStats(),
    antigravity: emptyStats(),
    codex: emptyStats(),
  };
  let totalToday = 0;
  let totalWeek = 0;

  for (const m of Object.values(db.messages)) {
    if (!m.usage) continue;
    const tokens = m.usage.inputTokens + m.usage.outputTokens;
    const day = datePart(m.at);
    const bucket = byProvider[m.usage.provider];
    if (!bucket) continue;
    if (inRange(day, weekStart, today)) {
      bucket.weekTokens += tokens;
      bucket.weekTurns += 1;
      totalWeek += tokens;
    }
    if (day === today) {
      bucket.todayTokens += tokens;
      bucket.todayTurns += 1;
      totalToday += tokens;
    }
  }
  return { byProvider, totalToday, totalWeek };
}

function UsageBar({ ratio, active }: { ratio: number; active: boolean }) {
  const pct = ratio <= 0 ? 0 : Math.max(8, Math.min(100, Math.round(ratio * 100)));
  return (
    <span className="inline-flex h-1.5 w-12 overflow-hidden rounded-full bg-sunken align-middle" aria-hidden>
      {pct > 0 && (
        <span
          className={`h-full rounded-full ${active ? 'bg-cta' : 'bg-ink-3'}`}
          style={{ width: `${pct}%` }}
        />
      )}
    </span>
  );
}

export function UsagePopover({ db, today, trigger }: { db: Db; today: ISODate; trigger: ReactNode }) {
  const navigate = useNavigate();
  const toast = useToast();
  const agentStatus = useAgentStatus();
  const updateSettings = useUpdateSettings();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'detailed' | 'compact'>('detailed');

  const activeProvider: AgentProviderId = db.settings.agent.provider ?? 'claude';
  const mode = db.settings.agent.mode;
  const realStatus = agentStatus.data && agentStatus.data.provider === activeProvider ? agentStatus.data : undefined;
  const signedIn = realStatus ? realStatus.signedIn : db.settings.agent.signedIn !== false;

  const { byProvider, totalToday, totalWeek } = useMemo(() => aggregateProviderUsage(db, today), [db, today]);

  const onSelectProvider = (provider: AgentProviderId, label: string) => {
    if (provider === activeProvider) {
      setOpen(false);
      navigate('/workspace/setup');
      return;
    }
    updateSettings.mutate(
      { agent: { ...db.settings.agent, provider } },
      {
        onSuccess: () => {
          void agentStatus.refetch();
          toast({ text: `Switched active provider to ${label}.` });
        },
      },
    );
  };

  return (
    <RadixPopover.Root open={open} onOpenChange={setOpen}>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          side="top"
          align="start"
          sideOffset={8}
          className="z-50 w-popover max-w-full overflow-hidden rounded-panel bg-surface text-ink shadow-elevated focus:outline-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="text-card font-semibold text-ink">Usage</span>
              <span className="text-caption text-ink-3">· all agents</span>
              <button
                type="button"
                aria-label="Refresh provider status"
                disabled={agentStatus.isFetching}
                onClick={() => void agentStatus.refetch()}
                className="flex size-6 cursor-pointer items-center justify-center rounded-chip text-ink-3 transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
              >
                <RefreshCw size={13} strokeWidth={1.75} className={agentStatus.isFetching ? 'animate-spin' : ''} aria-hidden />
              </button>
            </div>
            <span className="font-mono text-caption tabular-nums text-ink-3">
              {totalWeek > 0 ? `${formatTokens(totalWeek)} / 7d` : 'BYO-AI'}
            </span>
          </div>

          {/* Detailed / Compact segmented toggle */}
          <div className="px-4 pb-3">
            <div role="tablist" aria-label="Usage density" className="grid grid-cols-2 rounded-control bg-sunken p-0.5 shadow-ring">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'detailed'}
                onClick={() => setView('detailed')}
                className={`h-7 cursor-pointer rounded-chip text-caption font-medium transition-colors ${
                  view === 'detailed' ? 'bg-surface text-ink shadow-card' : 'text-ink-3 hover:text-ink'
                }`}
              >
                Detailed
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'compact'}
                onClick={() => setView('compact')}
                className={`h-7 cursor-pointer rounded-chip text-caption font-medium transition-colors ${
                  view === 'compact' ? 'bg-surface text-ink shadow-card' : 'text-ink-3 hover:text-ink'
                }`}
              >
                Compact
              </button>
            </div>
          </div>

          {/* Provider rows */}
          <div className="border-t border-line py-1.5">
            {AGENT_PROVIDERS.map((p) => {
              const isActive = p.id === activeProvider;
              const stats = byProvider[p.id];
              const hasTokens = stats.weekTokens > 0 || stats.todayTokens > 0;
              const hasTurns = stats.weekTurns > 0 || stats.todayTurns > 0;
              const badge = isActive
                ? signedIn
                  ? `Active · ${mode === 'api-key' ? 'API key' : 'CLI plan'}`
                  : 'Active · needs setup'
                : 'Available';

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectProvider(p.id, p.shortLabel)}
                  className="flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-hover"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-raised shadow-ring">
                    <ProviderIcon provider={p.id} size={16} />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-small font-medium text-ink">{p.shortLabel}</span>
                      {isActive && <span className={`size-1.5 rounded-full ${signedIn ? 'bg-ok' : 'bg-ink-4'}`} aria-hidden />}
                      <span className="truncate text-caption text-ink-3">{badge}</span>
                    </div>

                    {view === 'detailed' ? (
                      hasTokens ? (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-micro tabular-nums text-ink-2">
                          <span className="flex items-center gap-1.5">
                            <span className="text-ink-3">today</span>
                            <UsageBar ratio={totalToday > 0 ? stats.todayTokens / totalToday : 0} active={isActive} />
                            <span>{formatTokens(stats.todayTokens)}</span>
                          </span>
                          <span className="flex items-center gap-1.5">
                            <span className="text-ink-3">7d</span>
                            <UsageBar ratio={totalWeek > 0 ? stats.weekTokens / totalWeek : 0} active={isActive} />
                            <span>{formatTokens(stats.weekTokens)}</span>
                          </span>
                          <span className="text-ink-4">
                            {stats.weekTurns} {stats.weekTurns === 1 ? 'turn' : 'turns'}
                          </span>
                        </div>
                      ) : hasTurns ? (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-micro tabular-nums text-ink-2">
                          <span>today {stats.todayTurns} {stats.todayTurns === 1 ? 'turn' : 'turns'}</span>
                          <span>7d {stats.weekTurns} {stats.weekTurns === 1 ? 'turn' : 'turns'}</span>
                        </div>
                      ) : (
                        <span className="text-micro text-ink-4">
                          No turns logged in last 7 days
                        </span>
                      )
                    ) : (
                      <span className="font-mono text-micro tabular-nums text-ink-3">
                        {hasTokens
                          ? `today ${formatTokens(stats.todayTokens)} · 7d ${formatTokens(stats.weekTokens)}`
                          : hasTurns
                            ? `today ${stats.todayTurns} · 7d ${stats.weekTurns} turns`
                            : '0 turns (7d)'}
                      </span>
                    )}
                  </div>
                  <ChevronRight size={14} strokeWidth={1.75} className="shrink-0 text-ink-4" aria-hidden />
                </button>
              );
            })}
          </div>

          {/* Footer link */}
          <div className="border-t border-line py-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/workspace/setup');
              }}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-2 text-small text-ink-2 transition-colors hover:bg-hover hover:text-ink"
            >
              <span>Manage providers & API keys…</span>
              <ChevronRight size={14} strokeWidth={1.75} className="text-ink-4" aria-hidden />
            </button>
          </div>
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
