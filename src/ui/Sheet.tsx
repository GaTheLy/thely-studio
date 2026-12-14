import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './Button';

const PLACEMENT = {
  right: 'ml-auto h-full max-h-none w-100 border-l',
  // The phone's: rises from the bottom of the 390 px phone column, as tall as its content.
  bottom: 'mx-auto mt-auto mb-0 max-h-full w-phone rounded-t-panel border-t',
};

/**
 * A drawer (New idea, Make it, Posts, the change log; the phone's + sheet). Native <dialog>:
 * focus is trapped, Escape closes, the page behind is inert.
 */
export function Sheet({ open, onClose, title, placement = 'right', children }: { open: boolean; onClose: () => void; title: string; placement?: keyof typeof PLACEMENT; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={`m-0 max-w-full border-line bg-surface p-0 text-ink backdrop:bg-scrim ${PLACEMENT[placement]}`}
    >
      <div className="flex h-full max-h-dvh flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 id={titleId} className="text-section">{title}</h2>
          <Button variant="ghost" size="sm" icon={X} aria-label="Close" onClick={onClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-auto p-5">{children}</div>
      </div>
    </dialog>
  );
}
