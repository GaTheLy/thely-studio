import { Plus, X } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';

export interface TagOption { id: string; label: string }

/**
 * Tags you type, like a multi-select in Notion: the chosen ones as chips, then a box to type in.
 * Typing filters the existing tags; Enter picks the highlighted one or creates a new tag from
 * what you typed. Arrow keys move through the list, Backspace in an empty box removes the last
 * tag, Escape closes the list.
 */
export function TagInput({ label, values, options, onAdd, onRemove, onCreate, placeholder = 'Add…' }: {
  label: string;
  values: TagOption[];
  options: TagOption[];
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
  onCreate: (name: string) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const typed = text.trim();
  const chosen = new Set(values.map((v) => v.id));
  const matches = options.filter((o) => !chosen.has(o.id) && o.label.toLowerCase().includes(typed.toLowerCase()));
  const exact = options.some((o) => o.label.toLowerCase() === typed.toLowerCase());
  // The rows of the list: matching tags, then "Create …" when the text is new.
  const rows: ({ kind: 'pick'; option: TagOption } | { kind: 'create'; name: string })[] = [
    ...matches.map((option) => ({ kind: 'pick' as const, option })),
    ...(typed && !exact ? [{ kind: 'create' as const, name: typed }] : []),
  ];
  const at = Math.min(active, Math.max(rows.length - 1, 0));
  const choose = (i: number) => {
    const row = rows[i];
    if (!row) return;
    if (row.kind === 'pick') onAdd(row.option.id);
    else onCreate(row.name);
    setText('');
    setActive(0);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((at + 1) % Math.max(rows.length, 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((at - 1 + rows.length) % Math.max(rows.length, 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (open && rows.length) choose(at); }
    else if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'Backspace' && !text) { const last = values.at(-1); if (last) onRemove(last.id); }
  };

  return (
    <div className="relative">
      <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-control px-2 py-1 hover:bg-hover has-focus-visible:shadow-ring-strong">
        {values.map((v) => (
          <span key={v.id} className="inline-flex h-6 items-center gap-1 rounded-chip bg-raised px-2 text-small text-ink">
            {v.label}
            <button type="button" onClick={() => onRemove(v.id)} aria-label={`Remove ${v.label}`} className="tap -mr-1 inline-flex size-4 items-center justify-center rounded-tag text-ink-3 hover:bg-hover hover:text-ink">
              <X size={12} strokeWidth={2} aria-hidden />
            </button>
          </span>
        ))}
        <input
          role="combobox"
          aria-label={label}
          aria-expanded={open && rows.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && rows.length ? `${listId}-${at}` : undefined}
          value={text}
          placeholder={values.length ? '' : placeholder}
          onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
          className="h-6 min-w-24 flex-1 bg-transparent text-small text-ink outline-none placeholder:text-ink-4 touch:min-h-touch"
        />
      </div>
      {open && rows.length > 0 && (
        <ul id={listId} role="listbox" aria-label={label} className="absolute top-full left-0 z-10 mt-1 flex max-h-60 w-64 flex-col overflow-auto rounded-card bg-surface p-1 shadow-card">
          {rows.map((row, i) => (
            <li
              key={row.kind === 'pick' ? row.option.id : 'create'}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === at}
              // Pick on mouse down, before the box loses focus and the list closes.
              onMouseDown={(e) => { e.preventDefault(); choose(i); }}
              onMouseEnter={() => setActive(i)}
              className={`flex h-8 cursor-pointer items-center gap-2 rounded-control px-2 text-small text-ink touch:min-h-touch ${i === at ? 'bg-hover' : ''}`}
            >
              {row.kind === 'pick' ? row.option.label : <><Plus size={14} strokeWidth={1.75} aria-hidden />Create "{row.name}"</>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
