import { Check, ChevronDown, RefreshCw, Search } from 'lucide-react';
import { Popover as RadixPopover } from 'radix-ui';
import { useState } from 'react';
import { api } from '../../api';
import type { AgentEffort, AgentProviderId, Settings } from '../../domain/types';
import { activeModelLabel, AGENT_EFFORTS, modelsForProvider } from '../../domain/workspace';
import { useProviderModels, useUpdateSettings } from '../../hooks/useDb';

const EFFORT_STEPS: AgentEffort[] = ['low', 'medium', 'high'];

/**
 * Orca-style searchable Model + stepped Effort slider popover docked in the Composer footer.
 */
export function ModelPickerMenu({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const provider: AgentProviderId = settings.agent.provider ?? 'claude';
  const mode = settings.agent.mode;
  const activeModel = settings.agent.models?.[provider] ?? 'default';
  const effort: AgentEffort = settings.agent.effort ?? 'medium';
  const liveModels = useProviderModels(provider, mode);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const rawOptions = liveModels.data && liveModels.data.length > 0 ? liveModels.data : modelsForProvider(provider, mode);
  const options = rawOptions.filter((o) => o.id !== 'default');
  const displayOptions = options.length > 0 ? options : rawOptions;

  const filtered = query.trim()
    ? displayOptions.filter((o) => {
        const q = query.trim().toLowerCase();
        return o.label.toLowerCase().includes(q) || o.id.toLowerCase().includes(q);
      })
    : displayOptions;

  const resolvedActiveId =
    activeModel === 'default'
      ? (displayOptions[0]?.id ?? 'default')
      : activeModel;

  const label =
    displayOptions.find((m) => m.id === resolvedActiveId)?.shortLabel ??
    activeModelLabel(provider, mode, resolvedActiveId);
  const effortShort = AGENT_EFFORTS.find((e) => e.id === effort)?.shortLabel ?? 'Med';
  const effortIndex = Math.max(0, EFFORT_STEPS.indexOf(effort));

  const setModel = (modelId: string) => {
    update.mutate({
      agent: {
        ...settings.agent,
        models: { ...(settings.agent.models ?? {}), [provider]: modelId },
      },
    });
    setOpen(false);
    setQuery('');
  };

  const setEffort = (next: AgentEffort) => {
    update.mutate({
      agent: {
        ...settings.agent,
        effort: next,
      },
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await api.listProviderModels(provider, true);
      await liveModels.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <RadixPopover.Root open={open} onOpenChange={(next) => { setOpen(next); if (!next) setQuery(''); }}>
      <RadixPopover.Trigger asChild>
        <button
          type="button"
          aria-label="Choose model and reasoning effort"
          className="pressable inline-flex h-7 max-w-full cursor-pointer items-center gap-1 rounded-chip px-2 text-caption font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
        >
          <span className="truncate">{label}</span>
          <span className="text-ink-3">{effortShort}</span>
          <ChevronDown size={12} strokeWidth={1.75} className="shrink-0 text-ink-4" aria-hidden />
        </button>
      </RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          side="top"
          align="end"
          sideOffset={8}
          className="z-50 w-popover max-w-full overflow-hidden rounded-panel bg-surface text-ink shadow-elevated focus:outline-none"
        >
          {/* Search bar */}
          <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
            <Search size={14} strokeWidth={1.75} className="shrink-0 text-ink-4" aria-hidden />
            <input
              type="text"
              autoFocus
              aria-label="Search models"
              placeholder="Search models..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-small text-ink placeholder:text-ink-4 focus:outline-none"
            />
            <button
              type="button"
              aria-label="Refresh models"
              disabled={refreshing || liveModels.isFetching}
              onClick={() => void onRefresh()}
              className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-chip text-ink-4 transition-colors hover:bg-hover hover:text-ink disabled:opacity-40"
            >
              <RefreshCw size={12} strokeWidth={1.75} className={refreshing || liveModels.isFetching ? 'animate-spin' : ''} aria-hidden />
            </button>
          </div>

          {/* Model list */}
          <div className="max-h-64 overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <div className="px-2.5 py-4 text-center text-caption text-ink-4">No matching models.</div>
            ) : (
              filtered.map((opt) => {
                const selected = resolvedActiveId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setModel(opt.id)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-control px-2.5 py-2 text-left text-small transition-colors ${
                      selected ? 'bg-hover font-medium text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {selected && <Check size={14} strokeWidth={2} className="shrink-0 text-ink" aria-hidden />}
                  </button>
                );
              })
            )}
          </div>

          {/* Bottom stepped Effort bar (Orca style) */}
          <div className="flex items-center justify-between gap-3 border-t border-line bg-raised px-3.5 py-2.5">
            <span className="w-10 text-small font-medium text-ink">{effortShort}</span>
            <div
              role="radiogroup"
              aria-label="Reasoning effort"
              className="relative flex h-6 flex-1 items-center justify-between rounded-full bg-sunken px-2 shadow-ring"
            >
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-cta transition-all"
                style={{ width: effortIndex === 0 ? '24%' : effortIndex === 1 ? '56%' : '100%' }}
              />
              {EFFORT_STEPS.map((step, i) => {
                const isSelected = effort === step;
                const isFilled = i <= effortIndex;
                return (
                  <button
                    key={step}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={`${step} effort`}
                    onClick={() => setEffort(step)}
                    className="relative z-10 flex size-5 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-cta"
                  >
                    {isSelected ? (
                      <span className="size-4 rounded-full border border-cta bg-bg shadow-card" />
                    ) : (
                      <span className={`size-1.5 rounded-full ${isFilled ? 'bg-cta-ink opacity-70' : 'bg-ink-4'}`} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
