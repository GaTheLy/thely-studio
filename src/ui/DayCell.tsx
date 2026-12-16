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
    const [weekday, dayNum] = label.split(' ');
    return (
      <div className={`flex min-w-0 flex-col ${today ? 'bg-raised' : 'bg-surface'} ${dayOff ? 'hatch' : ''}`}>
        <div
          className="flex items-center justify-between gap-1.5 border-b border-line px-2.5 py-2"
          aria-current={today ? 'date' : undefined}
        >
          <span className={`text-micro font-medium uppercase tracking-wide ${today ? 'text-ink' : 'text-ink-3'}`}>
            {weekday ?? label}
          </span>
          {dayNum ? (
            <span
              className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-micro tabular-nums ${
                today ? 'bg-cta font-semibold text-cta-ink' : 'text-ink-2'
              }`}
            >
              {dayNum}
            </span>
          ) : null}
        </div>
        <div className="flex min-h-20 flex-1 flex-col gap-1.5 p-2">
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
