import { Info, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** A system note, e.g. "CDE doesn't post for you yet." */
export function Banner({ icon: Icon = Info, children, action }: { icon?: LucideIcon; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-card bg-raised px-4 py-3">
      <Icon size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" aria-hidden />
      <p className="flex-1 text-small text-ink-2">{children}</p>
      {action}
    </div>
  );
}
