import { Check, Copy, Sparkles } from 'lucide-react';
import type { Db, ID } from '../../domain/types';
import { usePickScriptHook } from '../../hooks/useDb';
import { useToast } from '../Toasts';

interface HookOption {
  id: ID;
  text: string;
}

/**
 * Interactive askUser-style Hook Picker rendered directly inside the Chat sidebar.
 * Clicking any option applies it immediately to Line 1 of the piece's script without
 * permanently cluttering the Script canvas.
 */
export function HookPickerCard({
  pieceId,
  options,
  db,
}: {
  pieceId: ID;
  options: HookOption[];
  db: Db;
}) {
  const pick = usePickScriptHook();
  const toast = useToast();
  const liveOptions = db.scripts[pieceId]?.hookOptions ?? [];
  const selectedId = liveOptions.find((o) => o.selected)?.id;

  const onPick = (opt: HookOption, idx: number) => {
    pick.mutate(
      { pieceId, optionId: opt.id },
      {
        onSuccess: () => toast({ text: `Applied Hook ${idx + 1} to script.` }),
      },
    );
  };

  const onCopy = (e: React.MouseEvent, text: string, idx: number) => {
    e.stopPropagation();
    void navigator.clipboard?.writeText(text).then(() => {
      toast({ text: `Copied Hook ${idx + 1}.` });
    });
  };

  return (
    <div className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-caption font-medium text-ink">
          <Sparkles size={13} strokeWidth={1.75} className="text-cta" aria-hidden />
          Choose a hook
        </span>
        <span className="font-mono text-micro tabular-nums text-ink-3">
          {options.length} {options.length === 1 ? 'option' : 'options'}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        {options.map((opt, idx) => {
          const active = selectedId === opt.id;
          return (
            <div
              key={opt.id}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              onClick={() => onPick(opt, idx)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPick(opt, idx);
                }
              }}
              className={`group flex cursor-pointer items-start gap-2.5 rounded-control border p-2.5 text-left transition-colors ${
                active
                  ? 'border-cta bg-raised text-ink'
                  : 'border-line bg-bg text-ink-2 hover:border-line-strong hover:bg-hover hover:text-ink'
              }`}
            >
              <span
                className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-chip font-mono text-micro tabular-nums ${
                  active ? 'bg-cta text-cta-ink' : 'bg-sunken text-ink-3'
                }`}
              >
                {active ? <Check size={12} strokeWidth={2.25} aria-hidden /> : idx + 1}
              </span>
              <span className="min-w-0 flex-1 text-small leading-relaxed">{opt.text}</span>
              <button
                type="button"
                aria-label={`Copy Hook ${idx + 1}`}
                onClick={(e) => onCopy(e, opt.text, idx)}
                className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-chip text-ink-4 opacity-0 transition-opacity hover:bg-hover hover:text-ink group-hover:opacity-100 focus-visible:opacity-100"
              >
                <Copy size={12} strokeWidth={1.75} aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
