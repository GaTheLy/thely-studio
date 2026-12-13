import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ItemOp } from '../../../domain/items';
import type { Output } from '../../../domain/types';
import { useEditThumbnails } from '../../../hooks/useDb';
import { useToast } from '../../../shell/Toasts';
import { Button, EditableText, Input, Text, ThumbnailSketch } from '../../../ui';

type Concept = NonNullable<Output['thumbnails']>[number];

/**
 * Thumbnail ideas for a YouTube post. The agent can suggest some; every one can be edited or
 * removed (with Undo), and you can add your own. Each change applies to the concepts as they are now.
 */
export function ThumbnailConcepts({ output: o }: { output: Output }) {
  const edit = useEditThumbnails();
  const toast = useToast();
  const [adding, setAdding] = useState('');
  const concepts = o.thumbnails ?? [];
  const send = (op: ItemOp<Concept>) => edit.mutate({ outputId: o.id, op }, { onError: (e) => toast({ text: e.message }) });
  const remove = (t: Concept, at: number) => {
    send({ kind: 'remove', id: t.id });
    toast({ text: `Removed the concept "${t.text}".`, undo: () => send({ kind: 'add', item: t, at }) });
  };

  return (
    <div className="flex flex-col gap-2">
      <Text as="span" variant="caption" tone="muted">Thumbnail concepts</Text>
      {concepts.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {concepts.map((t, i) => (
            <div key={t.id} className="flex flex-col gap-1.5">
              <ThumbnailSketch text={t.text} />
              <div className="flex items-start gap-1">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <EditableText label={`Thumbnail ${i + 1} text`} value={t.text} size="small" onCommit={(text) => (text.trim() ? text.trim() !== t.text && send({ kind: 'edit', id: t.id, patch: { text: text.trim() } }) : remove(t, i))} />
                  <EditableText label={`Thumbnail ${i + 1}, why it works`} value={t.why} placeholder="Why it works" size="caption" tone="muted" onCommit={(why) => why.trim() !== t.why && send({ kind: 'edit', id: t.id, patch: { why: why.trim() } })} />
                </div>
                <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove the concept "${t.text}"`} onClick={() => remove(t, i)} />
              </div>
            </div>
          ))}
        </div>
      )}
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!adding.trim()) return;
          send({ kind: 'add', item: { id: crypto.randomUUID(), text: adding.trim(), why: '' } });
          setAdding('');
        }}
      >
        <div className="min-w-0 flex-1"><Input aria-label="Add a thumbnail concept" placeholder="Words on the thumbnail" value={adding} onChange={(e) => setAdding(e.target.value)} /></div>
        <Button type="submit" size="sm" icon={Plus} disabled={!adding.trim()}>Add a concept</Button>
      </form>
    </div>
  );
}
