import type { ReactNode } from 'react';
import type { DragItem } from './drag';
import { DropZone } from './DropZone';

/**
 * One day. `cell` is a square in the month grid (hairlines come from the grid);
 * `column` is a day in the Next 7 days strip, with an underlined header.
 * Today is marked; days off are hatched and labelled. Items can be dropped on it.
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
  onDropItem: (item: DragItem) => void;
  children?: ReactNode;
}) {
  const offLabel = dayOff && <span className="text-small text-ink-4">Day off</span>;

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
    <div className={`flex min-h-32 min-w-0 flex-col p-2 ${dayOff ? 'hatch' : muted ? 'bg-bg' : 'bg-surface'}`}>
      <DropZone label={fullLabel} onDropItem={onDropItem} fill>
        <span
          className={`flex size-6 items-center justify-center text-body ${today ? 'rounded-full bg-ink text-surface' : muted ? 'text-ink-3' : 'text-ink'} ${today ? '' : '-ml-1.5'}`}
          aria-current={today ? 'date' : undefined}
        >
          {label}
        </span>
        {offLabel}
        <div className="flex min-w-0 flex-col gap-1.5">{children}</div>
      </DropZone>
    </div>
  );
}
