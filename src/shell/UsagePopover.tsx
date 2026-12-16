import { Popover as RadixPopover } from 'radix-ui';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { addDays, datePart, inRange } from '../domain/dates';
import type { AgentProviderId, Db, ISODate } from '../domain/types';
import { AGENT_PROVIDERS } from '../domain/workspace';
import { useAllProviderStatuses } from '../hooks/useDb';
import { ProviderIcon } from '../ui';

interface ProviderStats {
  todayIn: number;
  todayOut: number;
  todayTurns: number;
  weekIn: number;
  weekOut: number;
  weekTurns: number;
}

function emptyStats(): ProviderStats {
  return { todayIn: 0, todayOut: 0, todayTurns: 0, weekIn: 0, weekOut: 0, weekTurns: 0 };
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
  let totalTodayIn = 0;
  let totalTodayOut = 0;
  let totalWeekIn = 0;
  let totalWeekOut = 0;

  for (const m of Object.values(db.messages)) {
    if (!m.usage) continue;
    const inp = m.usage.inputTokens;
    const out = m.usage.outputTokens;
    const day = datePart(m.at);
    const bucket = byProvider[m.usage.provider];
    if (!bucket) continue;
    if (inRange(day, weekStart, today)) {
      bucket.weekIn += inp;
      bucket.weekOut += out;
      bucket.weekTurns += 1;
      totalWeekIn += inp;
      totalWeekOut += out;
    }
    if (day === today) {
      bucket.todayIn += inp;
      bucket.todayOut += out;
      bucket.todayTurns += 1;
      totalTodayIn += inp;
      totalTodayOut += out;
    }
  }
  return {
    byProvider,
    totalTodayIn,
    totalTodayOut,
    totalWeekIn,
    totalWeekOut,
    totalToday: totalTodayIn + totalTodayOut,
    totalWeek: totalWeekIn + totalWeekOut,
  };
}

export function UsagePopover({ db, today, trigger }: { db: Db; today: ISODate; trigger: ReactNode }) {
  const navigate = useNavigate();
  const allStatuses = useAllProviderStatuses();
  const [open, setOpen] = useState(false);

  const { byProvider, totalWeekIn, totalWeekOut, totalWeek } = useMemo(
    () => aggregateProviderUsage(db, today),
    [db, today],
  );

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
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-card font-semibold text-ink">Usage</span>
              <span className="text-caption text-ink-3">· 7d</span>
              <button
                type="button"
                aria-label="Refresh provider status"
                disabled={allStatuses.isFetching}
                onClick={() => void allStatuses.refetch()}
                className="flex size-6 cursor-pointer items-center justify-center rounded-chip text-ink-3 transition-colors hover:bg-hover hover:text-ink disabled:opacity-50"
              >
                <RefreshCw size={13} strokeWidth={1.75} className={allStatuses.isFetching ? 'animate-spin' : ''} aria-hidden />
              </button>
            </div>
            <span className="font-mono text-micro tabular-nums text-ink-3">
              {totalWeek > 0 ? `${formatTokens(totalWeekIn)} in · ${formatTokens(totalWeekOut)} out` : 'BYO-AI'}
            </span>
          </div>

          {/* Compact non-clickable provider rows */}
          <div className="border-t border-line py-1.5">
            {AGENT_PROVIDERS.map((p) => {
              const st = allStatuses.data?.[p.id];
              const configured = Boolean(st?.cli.signedIn || st?.apiKey.hasKey);
              const stats = byProvider[p.id];
              const hasWeekTokens = stats.weekIn > 0 || stats.weekOut > 0;
              const hasTodayTokens = stats.todayIn > 0 || stats.todayOut > 0;
              const hasTurns = stats.weekTurns > 0 || stats.todayTurns > 0;

              const modeParts: string[] = [];
              if (st?.cli.signedIn) modeParts.push('CLI');
              if (st?.apiKey.hasKey) modeParts.push('API');
              const statusText = configured ? `Configured · ${modeParts.join(' + ')}` : 'Not configured';

              return (
                <div
                  key={p.id}
                  className="flex items-center gap-3 px-4 py-2"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-raised shadow-ring">
                    <ProviderIcon provider={p.id} size={15} />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-small font-medium text-ink">{p.shortLabel}</span>
                      <span className={`size-1.5 rounded-full ${configured ? 'bg-ok' : 'bg-ink-4'}`} aria-hidden />
                      <span className="truncate text-caption text-ink-3">{statusText}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-micro tabular-nums text-ink-3">
                      {hasWeekTokens ? (
                        <>
                          {hasTodayTokens && (
                            <span>
                              today {formatTokens(stats.todayIn)} in · {formatTokens(stats.todayOut)} out
                            </span>
                          )}
                          <span>
                            7d {formatTokens(stats.weekIn)} in · {formatTokens(stats.weekOut)} out
                          </span>
                        </>
                      ) : hasTurns ? (
                        <span>
                          today {stats.todayTurns} · 7d {stats.weekTurns} {stats.weekTurns === 1 ? 'turn' : 'turns'}
                        </span>
                      ) : (
                        <span className="text-ink-4">0 in · 0 out (7d)</span>
                      )}
                    </div>
                  </div>
                </div>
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
              <span>Manage providers &amp; API keys…</span>
              <ChevronRight size={14} strokeWidth={1.75} className="text-ink-4" aria-hidden />
            </button>
          </div>
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
