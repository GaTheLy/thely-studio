import type { DragEvent, ReactNode } from 'react';
import type { DragItem } from './drag';
import { DropZone } from './DropZone';

/** A day's number; today's sits in an `ink` circle. */
export function DayNumber({ children, today, muted }: { children: ReactNode; today?: boolean; muted?: boolean }) {
  return (
    <span
      className={`inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1 text-small whitespace-nowrap ${today ? 'bg-ink font-medium text-surface' : muted ? 'text-ink-3' : 'text-ink'}`}
      aria-current={today ? 'date' : undefined}
    >
      {children}
    </span>
  );
}

/**
 * One day, and a drop zone. `cell` fills its square in the month grid (hairlines come
 * from the grid) and clips what doesn't fit; `column` is a day in the Next 7 days strip,
 * with an underlined header. Days off are hatched and labelled.
 */
export function DayCell({
  variant = 'cell',
  label,
  fullLabel,
  today,
  dayOff,
  muted,
  onDropItem,
  children,
}: {
  variant?: 'cell' | 'column';
  label: string;
  fullLabel: string;
  today?: boolean;
  dayOff?: boolean;
  muted?: boolean;
  onDropItem: (item: DragItem, e: DragEvent<HTMLDivElement>) => void;
  children?: ReactNode;
}) {
  const offLabel = dayOff && <span className="text-caption text-ink-4">Day off</span>;

  if (variant === 'column') {
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <div className={`border-b pb-2 font-mono text-caption ${today ? 'border-b-2 border-ink font-medium text-ink' : 'border-line text-ink-3'}`} aria-current={today ? 'date' : undefined}>
          {label}
          {today && <span className="font-normal"> · today</span>}
        </div>
        <div className={`flex min-h-16 flex-col rounded-control ${dayOff ? 'hatch p-1' : ''}`}>
          <DropZone label={fullLabel} onDropItem={onDropItem} fill>
            {offLabel}
            {children}
          </DropZone>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex h-full min-h-0 min-w-0 flex-col overflow-hidden p-1 ${dayOff ? 'hatch' : muted ? 'bg-bg' : 'bg-surface'}`}>
      <DropZone label={fullLabel} onDropItem={onDropItem} fill>
        <div className="flex items-center gap-1.5">
          <DayNumber today={today} muted={muted}>{label}</DayNumber>
          {offLabel}
        </div>
        <div className="-mt-1 flex min-w-0 flex-col gap-1">{children}</div>
      </DropZone>
    </div>
  );
}
