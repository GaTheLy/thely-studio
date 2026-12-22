import { GripVertical, Send, X } from 'lucide-react';
import type { DragEvent, HTMLAttributes, KeyboardEvent, ReactNode } from 'react';
import { AgentCaret, TrackedChange } from './Agent';
import { Button } from './Button';
import { EditableText } from './EditableText';
import { startDrag } from './drag';

/** A grey filming note under a line in the Doc style ("Close-up, a page full of symbols"). Editable. */
export function FilmingNote({ value, onCommit, label }: { value: string; onCommit: (text: string) => void; label: string }) {
  return (
    <div className="inline-flex max-w-full items-baseline gap-1.5 rounded-tag bg-raised px-1.5">
      <span className="text-micro text-ink-3" aria-hidden>Film</span>
      <EditableText value={value} onCommit={onCommit} label={label} size="caption" tone="muted" placeholder="Filming note" />
    </div>
  );
}

/** A comment on a line: what it covers (when it spans lines), its text, then Send to agent (once) and Resolve. */
export function ScriptComment({ text, scope, sent, onSend, onResolve }: { text: string; scope?: string; sent: boolean; onSend: () => void; onResolve: () => void }) {
  return (
    <div className="flex flex-wrap items-start gap-x-2 gap-y-1 rounded-control bg-raised px-3 py-2">
      <span className="flex min-w-40 flex-1 basis-48 flex-col gap-0.5">
        {scope && <span className="text-caption text-ink-3">{scope}</span>}
        <span className="text-small text-ink-2">{text}</span>
      </span>
      {sent ? (
        <span className="pt-0.5 text-caption text-ink-3">Sent to the agent</span>
      ) : (
        <Button size="sm" variant="ghost" icon={Send} onClick={onSend}>Send to agent</Button>
      )}
      <Button size="sm" variant="ghost" icon={X} aria-label="Resolve comment" onClick={onResolve} />
    </div>
  );
}

/**
 * A row's handle. Drag it to reorder, or press Alt with up or down. When rows can be
 * selected, clicking it (Shift for a range) or pressing Space selects the row, and the
 * handle passes other keys on (arrows between rows, Delete) through `onKeyDown`.
 */
export function DragHandle({ id, label, onMove, selected, onToggle, onKeyDown, domId }: {
  id: string;
  label: string;
  onMove: (delta: -1 | 1) => void;
  selected?: boolean;
  onToggle?: (range: boolean) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void;
  domId?: string;
}) {
  const selectable = onToggle !== undefined;
  return (
    <span draggable onDragStart={(e: DragEvent) => startDrag(e, { kind: 'row', id })} className="inline-flex cursor-grab">
      <Button
        id={domId}
        size="sm"
        variant="ghost"
        icon={GripVertical}
        aria-label={selectable ? `${label}. Click or Space to select, Shift for a range; drag or Alt with up or down to move.` : `Move ${label}. Drag, or press Alt with up or down.`}
        aria-pressed={selectable ? !!selected : undefined}
        onClick={(e) => onToggle?.(e.shiftKey)}
        onKeyDown={(e) => {
          if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
            e.preventDefault();
            return onMove(e.key === 'ArrowUp' ? -1 : 1);
          }
          if (selectable && e.key === ' ') {
            e.preventDefault();
            return onToggle(e.shiftKey);
          }
          onKeyDown?.(e);
        }}
      />
    </span>
  );
}

/** Row actions (move, delete) that show while the row is hovered or has focus. The row needs `group`. */
export function RowTools({ children, show }: { children: ReactNode; show?: boolean }) {
  return <div className={`flex shrink-0 items-start gap-0.5 ${show ? '' : 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100'}`}>{children}</div>;
}

/** One line of a Doc-style script: a gutter for its tools, then the line. Selected lines are shaded. */
export function ScriptLine({ selected, gutter, children, ...rest }: { selected?: boolean; gutter: ReactNode; children: ReactNode } & Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'children'>) {
  return (
    <div className={`group flex items-start gap-2 rounded-control px-1 py-1 ${selected ? 'bg-raised' : ''}`} {...rest}>
      <div className="flex w-16 shrink-0 justify-end pt-0.5 touch:w-6">{gutter}</div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">{children}</div>
    </div>
  );
}

/** "3 lines selected", then what you can do with them. */
export function SelectionBar({ count, children }: { count: number; children: ReactNode }) {
  return (
    <div role="toolbar" aria-label="Selected lines" className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-card bg-surface px-4 py-2 shadow-card">
      <span className="flex-1 text-small text-ink">{count} {count === 1 ? 'line' : 'lines'} selected</span>
      {children}
    </div>
  );
}

/** A pending rewrite as one sentence: removed words struck, added ones underlined, both in accent. */
export function DiffText({ parts, size = 'reading' }: { parts: { kind: 'same' | 'del' | 'ins'; text: string }[]; size?: 'reading' | 'reading-lg' }) {
  return (
    <p className={`whitespace-pre-wrap text-ink ${size === 'reading-lg' ? 'text-reading-lg' : 'text-reading'}`}>
      {parts.map((p, i) => (p.kind === 'same' ? <span key={i}>{p.text}</span> : <TrackedChange key={i} kind={p.kind === 'del' ? 'delete' : 'insert'}>{p.text}</TrackedChange>))}
    </p>
  );
}

/** Above a script with a pending agent rewrite: what changed, then Compare, Reject and Accept all. */
export function ReviewBar({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-card bg-raised px-4 py-3">
      <AgentCaret />
      <p className="flex-1 text-small text-ink-2">{children}</p>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}
