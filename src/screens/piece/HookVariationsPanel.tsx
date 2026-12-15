import { Check, Copy, Sparkles } from 'lucide-react';
import type { ID, Script } from '../../domain/types';
import { usePickScriptHook } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { AgentCaret, Text } from '../../ui';

/**
 * Dedicated scannable Hook Variations cards: lets creators compare, select, and
 * one-click copy any hook option with sonner toast confirmation.
 */
export function HookVariationsPanel({
  pieceId,
  options,
  activeAudio,
}: {
  pieceId: ID;
  options: NonNullable<Script['hookOptions']>;
  activeAudio: string;
}) {
  const pick = usePickScriptHook();
  const toast = useToast();

  if (options.length === 0) return null;

  const copyHook = (text: string, index: number) => {
    void navigator.clipboard?.writeText(text).then(() => {
      toast({ text: `Hook ${index + 1} copied to clipboard.` });
    });
  };

  return (
    <section aria-label="Hook variations" className="flex flex-col gap-2.5 rounded-card bg-raised p-4 shadow-ring">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles size={14} strokeWidth={1.75} className="text-cta" aria-hidden />
          <Text as="h3" variant="card">Hook variations</Text>
          <AgentCaret kind="suggested" />
        </div>
        <Text as="span" variant="caption" tone="muted" mono>
          {options.length} options · click to select
        </Text>
      </div>

      <div className="grid grid-cols-1 gap-2.5 @2xl:grid-cols-3">
        {options.map((opt, idx) => {
          const selected = activeAudio === opt.text;
          return (
            <div
              key={opt.id}
              className={`flex flex-col justify-between gap-3 rounded-control bg-surface p-3 transition-shadow ${
                selected ? 'shadow-selected' : 'shadow-ring hover:shadow-ring-strong'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  pick.mutate({ pieceId, optionId: opt.id });
                  toast({ text: `Selected Hook ${idx + 1}.` });
                }}
                className="flex flex-1 cursor-pointer flex-col gap-2 text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-micro uppercase tracking-wider text-ink-3">Hook {idx + 1}</span>
                  {selected && (
                    <span className="inline-flex items-center gap-1 rounded-chip bg-cta-tint px-1.5 py-0.5 font-mono text-micro font-medium text-cta">
                      <Check size={11} strokeWidth={2.5} aria-hidden />
                      Active
                    </span>
                  )}
                </div>
                <p className="text-small leading-relaxed text-ink">{opt.text}</p>
              </button>

              <div className="flex items-center justify-end border-t border-line pt-2">
                <button
                  type="button"
                  onClick={() => copyHook(opt.text, idx)}
                  className="pressable inline-flex cursor-pointer items-center gap-1 rounded-chip px-2 py-1 text-caption font-medium text-ink-2 hover:bg-hover hover:text-ink"
                >
                  <Copy size={12} strokeWidth={1.75} aria-hidden />
                  Copy hook
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
