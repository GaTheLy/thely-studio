import { Moon, Sun } from 'lucide-react';
import { useMemo, useState } from 'react';
import { changesToday } from '../domain/changes';
import { timePart } from '../domain/dates';
import { AGENT_PROVIDERS, AGENT_TOOLS } from '../domain/workspace';
import { useAllProviderStatuses, useDb, useToday, useUndoChange } from '../hooks/useDb';
import { useTheme } from '../hooks/useTheme';
import { AgentCaret, Banner, EmptyState, ProviderIcon, Receipt, ReceiptList, Sheet } from '../ui';
import { aggregateProviderUsage, formatTokens, UsagePopover } from './UsagePopover';
import { useChangeLink } from './useChangeLink';

export function StatusBar() {
  const db = useDb();
  const allStatuses = useAllProviderStatuses();
  const today = useToday();
  const undo = useUndoChange();
  const link = useChangeLink();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();

  const changes = db.data ? changesToday(db.data, today).reverse() : [];
  const latestFind = db.data && Object.values(db.data.finds).filter((f) => f.kind === 'find').map((f) => f.savedAt).filter((t) => t.startsWith(today)).sort().pop();
  const checkedToday = db.data?.meta.lastResearchCheck?.startsWith(today) ? db.data.meta.lastResearchCheck : undefined;
  const lastResearch = checkedToday ?? latestFind;
  const sync = db.data?.settings.phone.lastSync;

  const configuredProviders = useMemo(() => {
    const statuses = allStatuses.data;
    if (!statuses) return [];
    return AGENT_PROVIDERS.filter((p) => {
      const st = statuses[p.id];
      return Boolean(st?.cli.signedIn || st?.apiKey.hasKey);
    });
  }, [allStatuses.data]);

  const usageSummary = useMemo(() => (db.data ? aggregateProviderUsage(db.data, today) : null), [db.data, today]);

  return (
    <footer className="flex h-statusbar shrink-0 items-center gap-3 overflow-hidden border-t border-line bg-raised px-3 font-mono text-micro tabular-nums text-ink-3">
      {!db.data ? (
        <span aria-label="Loading">…</span>
      ) : (
        <>
          <UsagePopover
            db={db.data}
            today={today}
            trigger={
              <button
                type="button"
                className="flex shrink-0 cursor-pointer items-center gap-2.5 rounded-tag px-1.5 py-0.5 text-ink transition-colors hover:bg-hover"
              >
                {configuredProviders.length > 0 ? (
                  <span className="flex items-center gap-2.5">
                    {configuredProviders.map((p) => (
                      <span key={p.id} className="inline-flex items-center gap-1.5">
                        <ProviderIcon provider={p.id} size={12} />
                        <span className="size-1.5 rounded-full bg-ok" aria-hidden />
                        <span>{p.shortLabel}</span>
                        <span className="text-ink-3">· configured</span>
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-ink-3">
                    <span className="size-1.5 rounded-full bg-ink-4" aria-hidden />
                    <span>{allStatuses.isLoading ? 'Checking AI…' : 'No AI configured'}</span>
                  </span>
                )}
                {usageSummary && usageSummary.totalToday > 0 && (
                  <span className="hidden text-ink-3 sm:inline">
                    · {formatTokens(usageSummary.totalTodayIn)} in / {formatTokens(usageSummary.totalTodayOut)} out
                  </span>
                )}
              </button>
            }
          />

          {lastResearch && <span className="hidden truncate md:inline">Research {timePart(lastResearch)}</span>}
          {db.data?.settings.advanced.showToolCount && <span className="hidden sm:inline">{AGENT_TOOLS.length} tools</span>}

          <span className="flex-1" />

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-tag px-1.5 py-0.5 text-ink transition-colors hover:bg-hover"
          >
            {changes.some((c) => !c.undone) && <AgentCaret />}
            <span>
              {changes.length} {changes.length === 1 ? 'change' : 'changes'} today
            </span>
          </button>

          <span className="hidden shrink-0 lg:inline">
            Local{sync ? ` · phone ${timePart(sync)}` : ''}
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
            title={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
            className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-tag text-ink-3 transition-colors hover:bg-hover hover:text-ink"
          >
            {theme === 'dark' ? <Sun size={12} strokeWidth={1.75} /> : <Moon size={12} strokeWidth={1.75} />}
          </button>
        </>
      )}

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
