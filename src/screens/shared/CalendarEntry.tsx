import type { CSSProperties, KeyboardEvent } from 'react';
import { PLATFORM_NAMES } from '../../domain/board';
import { WORK_NAMES, type CalendarItem } from '../../domain/calendar';
import { addDays, fmtDay, fromMinutes, toMinutes } from '../../domain/dates';
import type { ISODate } from '../../domain/types';
import { AgentCaret, FormatMarker, FormatTint, startDrag } from '../../ui';

export type Entry = Exclude<CalendarItem, { kind: 'day-off' }>;

/** Export deadlines and B-roll are neutral: they belong to no one format's identity. */
export const entryFamily = (item: Entry) => (item.kind === 'work' && (item.work === 'export-due' || item.work === 'broll') ? 'neutral' : item.family);

/**
 * A post (filled) or a work block (outlined).
 * `line`: one line in a month cell. `stack`: two short lines in the Next 7 days strip.
 * `block`: a card on the week's time grid, positioned by `style`.
 * Drag it, or focus it and press Alt with an arrow: ← → move a day; ↑ ↓ move a week,
 * or 30 minutes on the week grid (`vertical="time"`).
 */
export function CalendarEntry({
  item,
  changed,
  variant = 'line',
  vertical = 'week',
  style,
  oneLine,
  onMove,
  onOpen,
}: {
  item: Entry;
  changed?: boolean;
  variant?: 'line' | 'stack' | 'block';
  vertical?: 'week' | 'time';
  style?: CSSProperties;
  /** Week grid cards too short for two lines show "08:30 · title" on one. */
  oneLine?: boolean;
  onMove: (date: ISODate, time?: string) => void;
  onOpen: () => void;
}) {
  const isPost = item.kind === 'post';
  const what = isPost ? PLATFORM_NAMES[item.platform] : WORK_NAMES[item.work];
  const head = item.time ? `${item.time} · ${what}` : what;
  const family = entryFamily(item);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      return onOpen();
    }
    if (!e.altKey) return;
    const days = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const up = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!days && !up) return;
    e.preventDefault();
    if (days) return onMove(addDays(item.date, days), item.time);
    if (up && vertical === 'time' && item.time) return onMove(item.date, fromMinutes(toMinutes(item.time) + up * 30));
    if (up && vertical === 'week') onMove(addDays(item.date, up * 7), item.time);
  };

  const common = {
    family,
    outlined: !isPost,
    id: `entry-${item.id}`,
    role: 'button',
    tabIndex: 0,
    draggable: true,
    'aria-label': `${head}, ${item.title}, ${fmtDay(item.date)}${changed ? ', changed by the agent' : ''}. Alt and arrow keys move it.`,
    title: `${head} · ${item.title}`,
    onDragStart: (e: React.DragEvent) => startDrag(e, { kind: isPost ? 'output' : 'block', id: item.id }),
    onClick: onOpen,
    onKeyDown,
  } as const;

  if (variant === 'line') {
    return (
      <FormatTint {...common} dense>
        <span className="flex min-w-0 items-center gap-1.5">
          <FormatMarker family={family} hollow={!isPost} />
          {item.time && <span className="shrink-0 font-mono">{item.time}</span>}
          <span className="min-w-0 flex-1 truncate text-ink">{isPost ? item.title : `${what} · ${item.title}`}</span>
          {changed && <AgentCaret />}
        </span>
      </FormatTint>
    );
  }

  if (variant === 'stack') {
    return (
      <div
        id={common.id}
        role={common.role}
        tabIndex={common.tabIndex}
        draggable={common.draggable}
        aria-label={common['aria-label']}
        title={common.title}
        onDragStart={common.onDragStart}
        onClick={common.onClick}
        onKeyDown={common.onKeyDown}
        className="pressable group flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-control bg-raised px-2 py-1.5 text-left shadow-ring transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <FormatMarker family={family} hollow={!isPost} />
          <span className="min-w-0 flex-1 truncate font-mono text-micro tabular-nums text-ink-3">{head}</span>
          {changed && <AgentCaret />}
        </span>
        <span className="block truncate text-caption font-medium text-ink">{item.title}</span>
      </div>
    );
  }

  return (
    <div className="absolute px-px" style={style}>
      <FormatTint {...common} dense fill>
        {oneLine ? (
          <span className="flex min-w-0 items-center gap-1">
            <span className="shrink-0 font-mono">{item.time}</span>
            <span className="min-w-0 flex-1 truncate text-ink">{item.title}</span>
            {changed && <AgentCaret />}
          </span>
        ) : (
          <>
            <span className="flex min-w-0 items-center gap-1 font-mono">
              <span className="min-w-0 flex-1 truncate">{head}</span>
              {changed && <AgentCaret />}
            </span>
            <span className="block truncate text-ink">{item.title}</span>
          </>
        )}
      </FormatTint>
    </div>
  );
}
