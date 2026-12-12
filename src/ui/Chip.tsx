import type { HTMLAttributes, ReactNode } from 'react';
import type { FormatFamily } from '../domain/format';
import { FormatDot } from './Format';

/** Platform or output label. */
export function Chip({ children, family }: { children: ReactNode; family?: FormatFamily }) {
  return (
    <span className="inline-flex h-5 max-w-full items-center gap-1.5 rounded-chip bg-raised px-2 text-caption text-ink-2">
      {family && <FormatDot family={family} />}
      <span className="truncate">{children}</span>
    </span>
  );
}

/** An outlined pill you can drag and focus: an unscheduled post in the calendar tray. */
export function TrayChip({ family, children, ...rest }: { family: FormatFamily; children: ReactNode } & Omit<HTMLAttributes<HTMLDivElement>, 'className'>) {
  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      className="inline-flex h-9 cursor-grab items-center gap-2 rounded-control bg-surface px-3 text-body text-ink shadow-ring hover:bg-bg"
      {...rest}
    >
      <FormatDot family={family} />
      <span className="truncate">{children}</span>
    </div>
  );
}
