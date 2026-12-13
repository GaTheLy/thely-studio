import { Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useToast } from '../../shell/Toasts';
import { Button, Checkbox, EditableText, Input, ListGroup, Section, Text } from '../../ui';

export interface ResearchItem { id: string; text: string; sub?: string; done?: boolean }

/**
 * One list of an idea's research, all by hand: every line can be edited, removed or ticked, and
 * new ones added. The agent fills these too; what it added is just as editable.
 */
export function ResearchList({ title, items, empty, addLabel, subLabel, numbered = false, footer, onChange, onToggle }: {
  title: string;
  items: ResearchItem[];
  empty: string;
  addLabel: string;
  /** When items have a second line (why to read it, a note), its label for screen readers. */
  subLabel?: string;
  numbered?: boolean;
  footer?: ReactNode;
  onChange: (items: ResearchItem[]) => void;
  /** Lists that get ticked off (reading, needs). */
  onToggle?: (id: string) => void;
}) {
  const [adding, setAdding] = useState('');
  const toast = useToast();
  const set = (id: string, patch: Partial<ResearchItem>) => onChange(items.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const remove = (item: ResearchItem) => {
    onChange(items.filter((x) => x.id !== item.id));
    toast({ text: `Removed "${item.text}".`, undo: () => onChange(items) });
  };

  return (
    <Section title={title}>
      {items.length === 0 ? <Text variant="small" tone="faint">{empty}</Text> : (
        <ListGroup>
          {items.map((item, i) => (
            <div key={item.id} className="flex items-start gap-2">
              {onToggle && <span className="pt-0.5"><Checkbox aria-label={`${item.done ? 'Done' : 'Not done'}: ${item.text}`} label={null} checked={Boolean(item.done)} onChange={() => onToggle(item.id)} /></span>}
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex gap-1">
                  {numbered && <Text as="span" variant="small" tone="muted" mono>{i + 1}.</Text>}
                  <div className="min-w-0 flex-1">
                    <EditableText label={title} value={item.text} size="small" tone={item.done ? 'muted' : 'default'} onCommit={(text) => (text.trim() ? set(item.id, { text: text.trim() }) : remove(item))} />
                  </div>
                </div>
                {subLabel && <EditableText label={subLabel} value={item.sub ?? ''} placeholder={`Add ${subLabel.toLowerCase()}`} size="caption" tone="muted" onCommit={(sub) => set(item.id, { sub: sub.trim() || undefined })} />}
              </div>
              <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove "${item.text}"`} onClick={() => remove(item)} />
            </div>
          ))}
        </ListGroup>
      )}
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!adding.trim()) return;
          onChange([...items, { id: crypto.randomUUID(), text: adding.trim() }]);
          setAdding('');
        }}
      >
        <div className="min-w-0 flex-1"><Input aria-label={addLabel} placeholder={addLabel} value={adding} onChange={(e) => setAdding(e.target.value)} /></div>
        <Button type="submit" size="sm" icon={Plus} disabled={!adding.trim()}>Add</Button>
      </form>
      {footer}
    </Section>
  );
}
