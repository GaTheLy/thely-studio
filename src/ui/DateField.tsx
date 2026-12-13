import { useState } from 'react';
import { Input } from './Form';

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * A date that saves when you leave it or press Enter, not on every keystroke: typing "27" into
 * the day would otherwise save the 2nd first. Escape or an invalid date (or one before `min`)
 * puts the saved value back.
 */
export function DateField({ value, onCommit, label, min, disabled }: { value: string; onCommit: (value: string) => void; label: string; min?: string; disabled?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== value && isDate(draft) && (!min || draft >= min)) onCommit(draft);
    setDraft(null);
  };
  return (
    <Input
      type="date"
      aria-label={label}
      value={draft ?? value}
      min={min}
      disabled={disabled}
      onFocus={() => setDraft(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          const input = e.currentTarget;
          setDraft(value);
          // Blur after the reset lands, so commit sees the saved value.
          requestAnimationFrame(() => input.blur());
        }
      }}
    />
  );
}
