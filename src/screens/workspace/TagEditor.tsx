import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, Chip, Input } from '../../ui';

/** Removable tags plus a field to add one (words to avoid, sources, days off). */
export function TagEditor({ items, onChange, label, addLabel, placeholder, type = 'text', show = (x) => x }: {
  items: string[];
  onChange: (next: string[]) => void;
  label: string;
  addLabel: string;
  placeholder?: string;
  type?: 'text' | 'date';
  show?: (item: string) => string;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (v && !items.includes(v)) onChange([...items, v].sort((a, b) => (type === 'date' ? a.localeCompare(b) : 0)));
    setDraft('');
  };
  return (
    <div className="flex flex-col gap-2">
      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {items.map((i) => <Chip key={i} label={show(i)} onRemove={() => onChange(items.filter((x) => x !== i))}>{show(i)}</Chip>)}
        </div>
      )}
      <div className="flex max-w-100 items-center gap-2">
        <div className="flex-1"><Input type={type} aria-label={label} placeholder={placeholder} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /></div>
        <Button size="sm" icon={Plus} disabled={!draft.trim()} onClick={add}>{addLabel}</Button>
      </div>
    </div>
  );
}
