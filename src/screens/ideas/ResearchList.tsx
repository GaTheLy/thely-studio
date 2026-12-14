import { Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useToast } from '../../shell/Toasts';
import { linkLabel, toLink } from '../../domain/urls';
import { Button, Checkbox, EditableText, Input, LinkField, ListGroup, Section, Text } from '../../ui';

export interface ResearchItem { id: string; text: string; sub?: string; url?: string; done?: boolean }

/** What a list can do, one line at a time; each change applies to the list as it is now. */
export interface ResearchActions {
  /** A pasted address comes in as `url`, with its short label as the text. */
  add: (text: string, url?: string) => void;
  /** `url: null` removes the link. */
  edit: (id: string, patch: { text?: string; sub?: string; url?: string | null }) => void;
  remove: (id: string) => void;
  /** Undo of a removal: the line goes back where it was. */
  restore: (item: ResearchItem, at: number) => void;
  /** Lists that get ticked off (reading, needs). */
  tick?: (id: string, done: boolean) => void;
}

/**
 * One list of an idea's research, all by hand: every line can be edited, removed (with Undo) or
 * ticked, and new ones added. The agent fills these too; what it added is just as editable.
 */
export function ResearchList({ title, items, empty, addLabel, subLabel, numbered = false, footer, actions }: {
  title: string;
  items: ResearchItem[];
  empty: string;
  addLabel: string;
  /** When items have a second line (why to read it, a note), what it's called. */
  subLabel?: string;
  numbered?: boolean;
  footer?: ReactNode;
  actions: ResearchActions;
}) {
  const [adding, setAdding] = useState('');
  const toast = useToast();
  const remove = (item: ResearchItem, at: number) => {
    actions.remove(item.id);
    toast({ text: `Removed "${item.text}".`, undo: () => actions.restore(item, at) });
  };

  return (
    <Section title={title}>
      {items.length === 0 ? <Text variant="small" tone="faint">{empty}</Text> : (
        <ListGroup>
          {items.map((item, i) => (
            <div key={item.id} className="group flex items-start gap-2">
              {actions.tick && <span className="pt-0.5"><Checkbox aria-label={item.text} label={null} checked={Boolean(item.done)} onChange={() => actions.tick?.(item.id, !item.done)} /></span>}
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex gap-1">
                  {numbered && <Text as="span" variant="small" tone="muted" mono>{i + 1}.</Text>}
                  <div className="min-w-0 flex-1">
                    <EditableText label={`${title}, line ${i + 1}`} value={item.text} size="small" tone={item.done ? 'muted' : 'default'} onCommit={(text) => (text.trim() ? text.trim() !== item.text && actions.edit(item.id, { text: text.trim() }) : remove(item, i))} />
                  </div>
                </div>
                {subLabel && <EditableText label={`${subLabel}, line ${i + 1}`} value={item.sub ?? ''} placeholder={`Add ${subLabel.toLowerCase()}`} size="caption" tone="muted" onCommit={(sub) => sub.trim() !== (item.sub ?? '') && actions.edit(item.id, { sub: sub.trim() })} />}
              </div>
              {/* A link shows when there is one; "Add link" only on hover or keyboard focus, so the list stays quiet. A phone has no hover, so there it always shows. */}
              <span className={item.url ? 'shrink-0' : 'shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 touch:opacity-100'}>
                <LinkField url={item.url} label={item.text} onCommit={(url) => actions.edit(item.id, { url: url ?? null })} />
              </span>
              <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove "${item.text}"`} onClick={() => remove(item, i)} />
            </div>
          ))}
        </ListGroup>
      )}
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!adding.trim()) return;
          const link = toLink(adding);
          if (link) actions.add(linkLabel(link), link);
          else actions.add(adding.trim());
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
