import type { ReactNode } from 'react';
import type { DragItem } from './drag';
import { DropZone } from './DropZone';

/**
 * One day on the calendar or the Next 7 days strip. Today is marked; days off
 * are hatched and labelled. Items can be dropped on it.
 */
export function DayCell({
  label,
  fullLabel,
  today,
  dayOff,
  muted,
  onDropItem,
  children,
}: {
  label: string;
  fullLabel: string;
  today?: boolean;
  dayOff?: boolean;
  muted?: boolean;
  onDropItem: (item: DragItem) => void;
  children?: ReactNode;
}) {
  return (
    <div className={`flex min-h-28 min-w-0 flex-col rounded-control p-1.5 ${dayOff ? 'hatch' : 'bg-surface'} ${muted ? 'opacity-60' : ''} shadow-ring`}>
      <DropZone label={fullLabel} onDropItem={onDropItem} fill>
        <div className="flex items-center justify-between gap-1 px-0.5">
          <span
            className={`font-mono text-caption ${today ? 'rounded-full bg-ink px-1.5 text-surface' : 'text-ink-3'}`}
            aria-current={today ? 'date' : undefined}
          >
            {label}
          </span>
          {dayOff && <span className="truncate text-micro text-ink-3">Day off</span>}
        </div>
        <div className="flex min-w-0 flex-col gap-1">{children}</div>
      </DropZone>
    </div>
  );
}
