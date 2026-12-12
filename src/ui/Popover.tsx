import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './Button';

/**
 * A small panel next to the thing that opened it, e.g. a day's full list from "+N more".
 * Native popover: it sits above everything, Escape and a click outside close it.
 */
export function Popover({ anchor, title, onClose, children }: { anchor: HTMLElement | null; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el || !anchor) return;
    const r = anchor.getBoundingClientRect();
    const width = 256;
    el.style.left = `${Math.min(Math.max(8, r.left), window.innerWidth - width - 8)}px`;
    el.style.top = `${Math.min(r.top, window.innerHeight - 320)}px`;
    el.showPopover();
    (el.querySelector<HTMLElement>('[role=button]') ?? el.querySelector<HTMLElement>('button'))?.focus();
    return () => {
      if (el.matches(':popover-open')) el.hidePopover();
    };
  }, [anchor]);

  return (
    <div
      ref={ref}
      popover="auto"
      role="dialog"
      aria-labelledby={titleId}
      onToggle={(e) => e.newState === 'closed' && onClose()}
      className="inset-auto m-0 flex max-h-80 w-64 flex-col gap-2 overflow-auto rounded-card bg-surface p-3 text-ink shadow-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id={titleId} className="text-card">{title}</h3>
        <Button size="sm" variant="ghost" icon={X} aria-label="Close" onClick={onClose} />
      </div>
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  );
}
