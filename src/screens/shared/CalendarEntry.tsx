import type { KeyboardEvent } from 'react';
import { PLATFORM_NAMES } from '../../domain/board';
import type { CalendarItem } from '../../domain/calendar';
import { addDays, fmtDay } from '../../domain/dates';
import type { ISODate, WorkKind } from '../../domain/types';
import { AgentCaret, FormatMarker, FormatTint, startDrag } from '../../ui';

export const WORK_NAMES: Record<WorkKind, string> = { shoot: 'Shoot', edit: 'Edit', broll: 'B-roll', 'export-due': 'Export due', target: 'Target' };

type Entry = Exclude<CalendarItem, { kind: 'day-off' }>;

/**
 * A post (filled) or a work block (outlined) on a day. Drag it to another day, or
 * focus it and press Alt with an arrow: left and right move a day, up and down a week.
 */
/** `compact` is two short lines (marker with time or work, then the title on one line) for the Next 7 days strip. */
export function CalendarEntry({ item, changed, compact = false, onMove, onOpen }: { item: Entry; changed?: boolean; compact?: boolean; onMove: (date: ISODate) => void; onOpen: () => void }) {
  const isPost = item.kind === 'post';
  const what = isPost ? PLATFORM_NAMES[item.platform] : WORK_NAMES[item.work];
  const head = item.time ? `${item.time} · ${what}` : what;
  const deadline = !isPost && (item.work === 'export-due' || item.work === 'broll');
  const family = deadline ? 'neutral' : item.family;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') return onOpen();
    if (!e.altKey) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    onMove(addDays(item.date, step));
  };

  return (
    <FormatTint
      family={family}
      outlined={!isPost}
      dense={compact}
      id={`entry-${item.id}`}
      role="button"
      tabIndex={0}
      draggable
      aria-label={`${head}, ${item.title}, ${fmtDay(item.date)}${changed ? ', changed by the agent' : ''}`}
      onDragStart={(e) => startDrag(e, { kind: isPost ? 'output' : 'block', id: item.id })}
      onClick={onOpen}
      onKeyDown={onKeyDown}
      title={compact ? `${head} · ${item.title}` : undefined}
    >
      {compact ? (
        <>
          <span className="flex min-w-0 items-center gap-1.5 font-mono">
            <FormatMarker family={family} hollow={!isPost} />
            <span className="min-w-0 flex-1 truncate">{item.time ?? what}</span>
            {changed && <AgentCaret />}
          </span>
          <span className="block truncate text-ink">{item.title}</span>
        </>
      ) : (
      <>
      <span className="flex items-start gap-1.5 font-mono">
        <span className="mt-1.5"><FormatMarker family={family} hollow={!isPost} /></span>
        {/* Time and name wrap as whole words: "12:00 ·" then "Instagram" under it. */}
        <span className="flex min-w-0 flex-1 flex-wrap gap-x-1">
          {item.time && <span className="whitespace-nowrap">{item.time} ·</span>}
          <span className="min-w-0 truncate">{what}</span>
        </span>
        {changed && <AgentCaret />}
      </span>
      <span className="mt-0.5 line-clamp-2 block text-small break-words hyphens-auto text-ink" title={item.title}>{item.title}</span>
      </>
      )}
    </FormatTint>
  );
}
