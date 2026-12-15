import { CornerDownLeft, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ID } from '../../domain/types';
import { usePickScriptHook } from '../../hooks/useDb';
import { useToast } from '../Toasts';

interface HookOption {
  id: ID;
  text: string;
}

/**
 * Docked askUser-style prompt that replaces/sits over the composer when the agent offers
 * hook options. Supports click, keyboard 1–3, an "Other…" custom instruction input, and Esc to dismiss.
 */
export function AskHookDock({
  pieceId,
  options,
  onCustom,
  onDismiss,
}: {
  pieceId: ID;
  options: HookOption[];
  onCustom: (text: string) => void;
  onDismiss: () => void;
}) {
  const pick = usePickScriptHook();
  const toast = useToast();
  const [otherOpen, setOtherOpen] = useState(false);
  const [customText, setCustomText] = useState('');

  const selectOption = (opt: HookOption, idx: number) => {
    if (pick.isPending) return;
    pick.mutate(
      { pieceId, optionId: opt.id },
      {
        onSuccess: () => toast({ text: `Applied Hook ${idx + 1} to script.` }),
      },
    );
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (otherOpen) setOtherOpen(false);
        else onDismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [otherOpen, onDismiss]);

  const submitCustom = () => {
    const trimmed = customText.trim();
    if (!trimmed) return;
    onCustom(trimmed);
    setCustomText('');
    setOtherOpen(false);
  };

  return (
    <div
      role="region"
      aria-label="Choose a hook"
      className="flex flex-col gap-2.5 border-t border-line bg-surface p-3.5 shadow-elevated"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-small font-medium text-ink">
          <Sparkles size={14} strokeWidth={1.75} className="text-cta" aria-hidden />
          Which hook do you want to use?
        </span>
        <button
          type="button"
          aria-label="Dismiss question"
          onClick={onDismiss}
          className="flex size-6 cursor-pointer items-center justify-center rounded-chip text-ink-3 transition-colors hover:bg-hover hover:text-ink"
        >
          <X size={14} strokeWidth={1.75} aria-hidden />
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        {options.map((opt, idx) => (
          <button
            key={opt.id}
            type="button"
            disabled={pick.isPending}
            onClick={() => selectOption(opt, idx)}
            className="group flex w-full cursor-pointer items-start gap-2.5 rounded-control border border-line bg-bg px-2.5 py-2 text-left transition-colors hover:border-cta hover:bg-hover disabled:opacity-50"
          >
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-chip bg-sunken font-mono text-micro tabular-nums text-ink-3 group-hover:bg-cta group-hover:text-cta-ink">
              {idx + 1}
            </span>
            <span className="min-w-0 flex-1 text-small leading-snug text-ink">{opt.text}</span>
          </button>
        ))}

        {!otherOpen ? (
          <button
            type="button"
            onClick={() => setOtherOpen(true)}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-control border border-dashed border-line px-2.5 py-2 text-left text-small text-ink-3 transition-colors hover:border-line-strong hover:bg-hover hover:text-ink"
          >
            <span className="flex size-5 shrink-0 items-center justify-center rounded-chip bg-sunken font-mono text-micro tabular-nums text-ink-4">
              {options.length + 1}
            </span>
            <span>Other… tell the agent what to change</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 rounded-control border border-line-strong bg-bg px-2.5 py-1.5">
            <input
              type="text"
              autoFocus
              aria-label="Custom hook direction"
              placeholder="e.g. Combine #1 and #3, make it punchier…"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitCustom();
                }
              }}
              className="min-w-0 flex-1 bg-transparent text-small text-ink placeholder:text-ink-4 focus:outline-none"
            />
            <button
              type="button"
              disabled={!customText.trim()}
              onClick={submitCustom}
              aria-label="Send custom direction"
              className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-chip bg-cta text-cta-ink disabled:opacity-40"
            >
              <CornerDownLeft size={13} strokeWidth={2} aria-hidden />
            </button>
          </div>
        )}
      </div>

      <span className="text-micro text-ink-4">
        Click an option to apply it straight to Line 1 of your script, or press Esc to skip.
      </span>
    </div>
  );
}
