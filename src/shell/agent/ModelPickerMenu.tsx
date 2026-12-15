import { Check, ChevronDown, RefreshCw } from 'lucide-react';
import { DropdownMenu as RadixDropdown } from 'radix-ui';
import { useState } from 'react';
import { api } from '../../api';
import type { AgentEffort, AgentProviderId, Settings } from '../../domain/types';
import { activeModelLabel, AGENT_EFFORTS, modelsForProvider } from '../../domain/workspace';
import { useProviderModels, useUpdateSettings } from '../../hooks/useDb';

/**
 * Orca-style inline Model · Effort selector pill docked right inside the Composer footer.
 * Switches the active provider's model and reasoning effort in 1 click without leaving chat.
 */
export function ModelPickerMenu({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const provider: AgentProviderId = settings.agent.provider ?? 'claude';
  const mode = settings.agent.mode;
  const activeModel = settings.agent.models?.[provider] ?? 'default';
  const effort: AgentEffort = settings.agent.effort ?? 'medium';
  const liveModels = useProviderModels(provider, mode);
  const [refreshing, setRefreshing] = useState(false);
  const options = liveModels.data && liveModels.data.length > 0 ? liveModels.data : modelsForProvider(provider, mode);
  const label = options.find((m) => m.id === activeModel)?.shortLabel ?? activeModelLabel(provider, mode, activeModel);
  const effortShort = AGENT_EFFORTS.find((e) => e.id === effort)?.shortLabel ?? 'Med';

  const onRefresh = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setRefreshing(true);
    try {
      await api.listProviderModels(provider, true);
      await liveModels.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const setModel = (modelId: string) => {
    update.mutate({
      agent: {
        ...settings.agent,
        models: { ...(settings.agent.models ?? {}), [provider]: modelId },
      },
    });
  };

  const setEffort = (next: AgentEffort) => {
    update.mutate({
      agent: {
        ...settings.agent,
        effort: next,
      },
    });
  };

  return (
    <RadixDropdown.Root>
      <RadixDropdown.Trigger asChild>
        <button
          type="button"
          aria-label="Choose model and reasoning effort"
          className="pressable inline-flex h-7 max-w-full cursor-pointer items-center gap-1 rounded-chip px-2 font-mono text-micro text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          <span className="truncate">{label}</span>
          <span className="text-ink-4">·</span>
          <span>{effortShort}</span>
          <ChevronDown size={11} strokeWidth={1.75} className="shrink-0 text-ink-4" aria-hidden />
        </button>
      </RadixDropdown.Trigger>
      <RadixDropdown.Portal>
        <RadixDropdown.Content
          side="top"
          align="end"
          sideOffset={8}
          className="z-50 w-popover max-w-full overflow-hidden rounded-card bg-surface p-1.5 text-ink shadow-elevated focus:outline-none"
        >
          <div className="flex items-center justify-between px-2 py-1">
            <span className="font-mono text-micro uppercase tracking-wider text-ink-4">
              Model ({mode === 'api-key' ? 'Direct API' : 'CLI plan'})
            </span>
            <button
              type="button"
              aria-label="Refresh available models"
              disabled={refreshing || liveModels.isFetching}
              onClick={(e) => void onRefresh(e)}
              className="flex size-5 cursor-pointer items-center justify-center rounded-chip text-ink-4 hover:bg-hover hover:text-ink disabled:opacity-40"
            >
              <RefreshCw size={11} strokeWidth={1.75} className={refreshing || liveModels.isFetching ? 'animate-spin' : ''} aria-hidden />
            </button>
          </div>
          <div className="max-h-60 overflow-y-auto">
            {options.map((opt) => {
              const selected = activeModel === opt.id;
              return (
                <RadixDropdown.Item
                  key={opt.id}
                  onSelect={() => setModel(opt.id)}
                  className="flex cursor-pointer items-start gap-2 rounded-chip px-2 py-1.5 text-left text-small outline-none transition-colors data-highlighted:bg-hover"
                >
                  <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center text-cta">
                    {selected && <Check size={13} strokeWidth={2.25} aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-ink">{opt.label}</span>
                    <span className="block text-micro text-ink-3">{opt.note}</span>
                  </span>
                </RadixDropdown.Item>
              );
            })}
          </div>

          <RadixDropdown.Separator className="my-1.5 h-px bg-line" />

          <div className="px-2 py-1 font-mono text-micro uppercase tracking-wider text-ink-4">
            Reasoning effort
          </div>
          <div className="grid grid-cols-3 gap-1 px-1.5 pb-1">
            {AGENT_EFFORTS.map((e) => {
              const active = effort === e.id;
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => setEffort(e.id)}
                  className={`h-7 cursor-pointer rounded-chip text-caption font-medium transition-colors ${
                    active ? 'bg-cta text-cta-ink' : 'bg-sunken text-ink-2 hover:bg-hover hover:text-ink'
                  }`}
                >
                  {e.label}
                </button>
              );
            })}
          </div>
        </RadixDropdown.Content>
      </RadixDropdown.Portal>
    </RadixDropdown.Root>
  );
}
