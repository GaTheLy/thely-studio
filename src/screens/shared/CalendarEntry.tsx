import type { KeyboardEvent } from 'react';
import { PLATFORM_NAMES } from '../../domain/board';
import type { CalendarItem } from '../../domain/calendar';
import { addDays, fmtDay } from '../../domain/dates';
import type { ISODate, WorkKind } from '../../domain/types';
import { AgentCaret, FormatTint, startDrag } from '../../ui';

export const WORK_NAMES: Record<WorkKind, string> = { shoot: 'Shoot', edit: 'Edit', broll: 'B-roll', 'export-due': 'Export due', target: 'Target' };

type Entry = Exclude<CalendarItem, { kind: 'day-off' }>;

/**
 * A post (filled) or a work block (outlined) on a day. Drag it to another day, or
 * focus it and press Alt with an arrow: left and right move a day, up and down a week.
 */
export function CalendarEntry({ item, changed, onMove, onOpen }: { item: Entry; changed?: boolean; onMove: (date: ISODate) => void; onOpen: () => void }) {
  const isPost = item.kind === 'post';
  const head = isPost ? `${item.time} ${PLATFORM_NAMES[item.platform]}` : `${item.time ? `${item.time} ` : ''}${WORK_NAMES[item.work]}`;
  const deadline = !isPost && (item.work === 'export-due' || item.work === 'target');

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
      family={deadline ? 'neutral' : item.family}
      outlined={!isPost}
      id={`entry-${item.id}`}
      role="button"
      tabIndex={0}
      draggable
      aria-label={`${head}, ${item.title}, ${fmtDay(item.date)}${changed ? ', changed by the agent' : ''}`}
      onDragStart={(e) => startDrag(e, { kind: isPost ? 'output' : 'block', id: item.id })}
      onClick={onOpen}
      onKeyDown={onKeyDown}
    >
      <span className="flex flex-wrap items-center gap-x-1 font-mono">
        {(isPost || item.time) && <span>{item.time}</span>}
        <span className="truncate">{isPost ? PLATFORM_NAMES[item.platform] : WORK_NAMES[item.work]}</span>
        {changed && <AgentCaret />}
      </span>
      <span className="line-clamp-2 break-words" title={item.title}>{item.title}</span>
    </FormatTint>
  );
}
