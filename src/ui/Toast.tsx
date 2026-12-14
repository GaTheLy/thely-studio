import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button';

/** A short note after something the user did, usually with Undo. The host announces it (a live region that is always there). */
export function Toast({ children, action, onClose }: { children: ReactNode; action?: ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-card bg-surface py-2 pr-2 pl-4 text-small text-ink shadow-card">
      <span>{children}</span>
      {action}
      <Button size="sm" variant="ghost" icon={X} aria-label="Dismiss" onClick={onClose} />
    </div>
  );
}
