import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';

const SIZE = {
  page: 'text-page',
  body: 'text-body',
  reading: 'text-reading',
  'reading-lg': 'text-reading-lg',
  card: 'text-card',
  small: 'text-small',
} as const;

/**
 * Plain text, edited in place. Commits on blur or Enter (Shift+Enter adds a line
 * when `multiline`). Escape restores the last committed value.
 */
export function EditableText({
  value,
  onCommit,
  label,
  placeholder,
  size = 'body',
  multiline = false,
}: {
  value: string;
  onCommit: (text: string) => void;
  label: string;
  placeholder?: string;
  size?: keyof typeof SIZE;
  multiline?: boolean;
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

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (e.key === 'Enter' && !(multiline && e.shiftKey)) {
      e.preventDefault();
      el.blur();
    } else if (e.key === 'Escape') {
      el.textContent = value;
      el.blur();
    }
  };

  return (
    <div
      ref={ref}
      role="textbox"
      aria-label={label}
      aria-multiline={multiline}
      contentEditable="plaintext-only"
      tabIndex={0}
      data-placeholder={placeholder}
      onBlur={commit}
      onKeyDown={onKeyDown}
      className={`-mx-1 rounded-tag px-1 whitespace-pre-wrap text-ink outline-none hover:bg-bg focus:bg-surface focus:ring-2 focus:ring-line-focus ${SIZE[size]}`}
    />
  );
}
