import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';

const SIZE = {
  page: 'text-page',
  section: 'text-section',
  body: 'text-body',
  reading: 'text-reading',
  'reading-lg': 'text-reading-lg',
  card: 'text-card',
  small: 'text-small',
  caption: 'text-caption',
} as const;

const TONE = { default: 'text-ink', muted: 'text-ink-3' } as const;

// A pending agent edit: added text underlined in accent; removed text struck and read-only.
const CHANGE = {
  insert: 'underline decoration-accent underline-offset-4',
  delete: 'line-through decoration-accent text-ink-3',
} as const;

/**
 * Plain text, edited in place. Commits on blur or Enter (Shift+Enter adds a line
 * when `multiline`). Escape restores the last committed value.
 * `onEnterAtEnd`: Enter with the caret at the end commits, then calls it (a script's next line).
 * `change="delete"` shows text the agent wants to cut; it can't be edited until reviewed.
 */
export function EditableText({
  value,
  onCommit,
  label,
  placeholder,
  size = 'body',
  tone = 'default',
  multiline = false,
  change,
  id,
  onEnterAtEnd,
  onBackspaceEmpty,
}: {
  value: string;
  onCommit: (text: string) => void;
  label: string;
  placeholder?: string;
  size?: keyof typeof SIZE;
  tone?: keyof typeof TONE;
  multiline?: boolean;
  change?: 'insert' | 'delete';
  id?: string;
  onEnterAtEnd?: () => void;
  /** Backspace in an empty line: delete it (scripts). */
  onBackspaceEmpty?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // The DOM owns the text while editing; sync from props only when not focused.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el && el.textContent !== value) el.textContent = value;
  }, [value]);

  const commit = () => {
    const text = ref.current?.textContent ?? '';
    if (text !== value) onCommit(text);
  };

  const atEnd = () => {
    const sel = window.getSelection();
    const el = ref.current;
    if (!sel || !el || !sel.isCollapsed) return false;
    const range = sel.getRangeAt(0).cloneRange();
    range.selectNodeContents(el);
    range.setStart(sel.getRangeAt(0).endContainer, sel.getRangeAt(0).endOffset);
    return range.toString().length === 0;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (e.key === 'Enter' && !(multiline && e.shiftKey)) {
      e.preventDefault();
      const next = onEnterAtEnd && atEnd();
      el.blur();
      if (next) onEnterAtEnd();
    } else if (e.key === 'Backspace' && onBackspaceEmpty && !(el.textContent ?? '').length) {
      e.preventDefault();
      onBackspaceEmpty();
    } else if (e.key === 'Escape') {
      el.textContent = value;
      el.blur();
    }
  };

  if (change === 'delete') {
    return (
      <del id={id} aria-label={`${label}, the agent suggests cutting it`} className={`block whitespace-pre-wrap ${SIZE[size]} ${CHANGE.delete}`}>
        {value}
      </del>
    );
  }

  return (
    <div
      ref={ref}
      id={id}
      role="textbox"
      aria-label={change === 'insert' ? `${label}, added by the agent` : label}
      aria-multiline={multiline}
      contentEditable="plaintext-only"
      tabIndex={0}
      data-placeholder={placeholder}
      onBlur={commit}
      onKeyDown={onKeyDown}
      className={`-mx-1 rounded-tag px-1 whitespace-pre-wrap outline-none touch:min-h-touch hover:bg-bg focus:bg-surface focus:ring-2 focus:ring-line-focus ${TONE[tone]} ${SIZE[size]} ${change ? CHANGE[change] : ''}`}
    />
  );
}

/** Puts the caret at the end of an editable line, e.g. after deleting the line below it. */
export function focusEnd(el: HTMLElement | null) {
  if (!el) return;
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}
