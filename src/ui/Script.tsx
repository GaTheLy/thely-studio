import { GripVertical, Send, X } from 'lucide-react';
import type { DragEvent, ReactNode } from 'react';
import { AgentCaret } from './Agent';
import { Button } from './Button';
import { EditableText } from './EditableText';
import { startDrag } from './drag';

/** A grey filming note under a line in the Doc style ("Close-up, alarm going off"). Editable. */
export function FilmingNote({ value, onCommit, label }: { value: string; onCommit: (text: string) => void; label: string }) {
  return (
    <div className="inline-flex max-w-full items-baseline gap-1.5 rounded-tag bg-raised px-1.5">
      <span className="text-micro text-ink-3" aria-hidden>Film</span>
      <EditableText value={value} onCommit={onCommit} label={label} size="caption" tone="muted" placeholder="Filming note" />
    </div>
  );
}

/** A comment on a line: its text, then Send to agent (once) and Resolve. */
export function ScriptComment({ text, sent, onSend, onResolve }: { text: string; sent: boolean; onSend: () => void; onResolve: () => void }) {
  return (
    <div className="flex items-start gap-2 rounded-control bg-raised px-3 py-2">
      <span className="flex-1 text-small text-ink-2">{text}</span>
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
 * Drag to reorder a row, or focus it and press Alt with up or down.
 * `onMove(-1 | 1)` moves it one place.
 */
export function DragHandle({ id, label, onMove }: { id: string; label: string; onMove: (delta: -1 | 1) => void }) {
  return (
    <span draggable onDragStart={(e: DragEvent) => startDrag(e, { kind: 'row', id })} className="inline-flex cursor-grab">
      <Button
        size="sm"
        variant="ghost"
        icon={GripVertical}
        aria-label={`Move ${label}. Drag, or press Alt with up or down.`}
        onKeyDown={(e) => {
          if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
          e.preventDefault();
          onMove(e.key === 'ArrowUp' ? -1 : 1);
        }}
      />
    </span>
  );
}

/** Row actions (move, delete) that show while the row is hovered or has focus. The row needs `group`. */
export function RowTools({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 flex-col items-center gap-0.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">{children}</div>;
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
