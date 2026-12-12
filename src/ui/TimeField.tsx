import { useState } from 'react';
import { isTimecode } from '../domain/time';

/**
 * A script time. Grey = estimated from reading speed; dark = set by hand (pinned).
 * Typing a valid time commits it, which pins it. Invalid input reverts.
 */
export function TimeField({
  value,
  pinned,
  onCommit,
  label,
}: {
  value: string;
  pinned: boolean;
  onCommit: (value: string) => void;
  label: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft !== null && draft !== value && isTimecode(draft)) onCommit(draft);
    setDraft(null);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={`${label}, ${pinned ? 'set by hand' : 'estimated'}`}
      value={draft ?? value}
      onFocus={() => setDraft(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setDraft(value);
          // Blur after the reset lands, so commit sees the original value.
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
        }
      }}
      className={`h-7 w-13 rounded-chip bg-transparent text-center font-mono text-caption hover:bg-bg ${
        pinned ? 'font-medium text-ink' : 'text-ink-4'
      }`}
    />
  );
}
