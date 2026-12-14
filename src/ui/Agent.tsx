import { ChevronUp } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from './Button';

type CaretKind = 'changed' | 'suggested';
const CARET_LABEL: Record<CaretKind, string> = {
  changed: 'Changed by the agent',
  suggested: 'Suggested by the agent',
};

/** The accent mark. The only thing the accent colour is for (with tracked changes). `onClick` or `to` (a link, the phone's) opens its receipt. */
export function AgentCaret({ kind = 'changed', onClick, to }: { kind?: CaretKind; onClick?: () => void; to?: string }) {
  const mark = <ChevronUp size={12} strokeWidth={2.5} className="text-accent" aria-hidden />;
  if (to) {
    return (
      <Link to={to} aria-label={CARET_LABEL[kind]} className="tap inline-flex size-4 shrink-0 items-center justify-center rounded-tag hover:bg-hover">
        {mark}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-label={CARET_LABEL[kind]} className="inline-flex size-4 items-center justify-center rounded-tag hover:bg-hover">
        {mark}
      </button>
    );
  }
  return (
    <span role="img" aria-label={CARET_LABEL[kind]} className="inline-flex size-4 items-center justify-center">
      {mark}
    </span>
  );
}

export interface ReceiptProps {
  title: string;
  tool: string;
  detail: string;
  undone?: boolean;
  onUndo?: () => void;
  onOpen?: () => void;
  /** Highlighted because its caret was clicked. */
  selected?: boolean;
  id?: string;
}

/** What the agent did: caret, title, mono tool and detail, then Undo or Open. */
export function Receipt({ title, tool, detail, undone, onUndo, onOpen, selected, id }: ReceiptProps) {
  const ref = useRef<HTMLDivElement>(null);
  const undoing = useRef(false);
  // The Undo button disappears once undone; keep keyboard focus on the receipt instead of losing it.
  useEffect(() => {
    if (undone && undoing.current) ref.current?.focus();
    undoing.current = false;
  }, [undone]);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  return (
    <div ref={ref} id={id} tabIndex={-1} className={`flex items-start gap-2 rounded-card p-3 ${selected ? 'shadow-selected' : ''}`}>
      {undone ? <span className="size-4 shrink-0" /> : <AgentCaret />}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={`text-body font-medium ${undone ? 'text-ink-3' : 'text-ink'}`}>{title}</span>
        <span className="font-mono text-caption text-ink-3">
          {tool} · {detail}
        </span>
      </div>
      {undone ? (
        <span className="pt-0.5 text-caption text-ink-3">Undone</span>
      ) : (
        <div className="flex gap-1">
          {onOpen && <Button size="sm" variant="ghost" onClick={onOpen}>Open</Button>}
          {onUndo && (
            <Button size="sm" onClick={() => {
              undoing.current = true;
              onUndo();
            }}>
              Undo
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Receipts grouped in one card, separated by hairlines. */
export function ReceiptList({ children }: { children: ReactNode }) {
  return <div className="flex flex-col divide-y divide-line rounded-card bg-surface shadow-ring">{children}</div>;
}

/** Proposed text the user accepts or dismisses. Nothing else moves. */
export function Suggestion({ text, onAccept, onDismiss }: { text: string; onAccept: () => void; onDismiss: () => void }) {
  return (
    <div className="flex flex-col gap-2 rounded-control bg-bg p-3">
      <div className="flex items-start gap-1">
        <AgentCaret kind="suggested" />
        <span className="text-body text-ink underline decoration-accent underline-offset-4">{text}</span>
      </div>
      <div className="flex gap-2 pl-5">
        <Button size="sm" onClick={onAccept}>Accept</Button>
        <Button size="sm" variant="ghost" onClick={onDismiss}>Dismiss</Button>
      </div>
    </div>
  );
}

/** A pending agent edit: removed text struck in accent, added text underlined in accent. */
export function TrackedChange({ kind, children }: { kind: 'insert' | 'delete'; children: ReactNode }) {
  if (kind === 'delete') {
    return (
      <del className="text-ink-3 decoration-accent">
        <span className="sr-only">Removed: </span>
        {children}
      </del>
    );
  }
  return (
    <ins className="underline decoration-accent underline-offset-4">
      <span className="sr-only">Added: </span>
      {children}
    </ins>
  );
}
