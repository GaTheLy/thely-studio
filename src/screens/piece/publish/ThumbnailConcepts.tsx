import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Output } from '../../../domain/types';
import { useUpdateOutput } from '../../../hooks/useDb';
import { useToast } from '../../../shell/Toasts';
import { Button, EditableText, Input, Text, ThumbnailSketch } from '../../../ui';

type Concept = NonNullable<Output['thumbnails']>[number];

/**
 * Thumbnail ideas for a YouTube post. The agent can suggest some; every one can be edited or
 * removed, and you can add your own.
 */
export function ThumbnailConcepts({ output: o }: { output: Output }) {
  const update = useUpdateOutput();
  const [adding, setAdding] = useState('');
  const concepts = o.thumbnails ?? [];
  const save = (thumbnails: Concept[]) => update.mutate({ id: o.id, patch: { thumbnails } });
  const toast = useToast();
  const set = (id: string, patch: Partial<Concept>) => save(concepts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const remove = (t: Concept) => {
    save(concepts.filter((x) => x.id !== t.id));
    toast({ text: `Removed the concept "${t.text}".`, undo: () => save(concepts) });
  };

  return (
    <div className="flex flex-col gap-2">
      <Text as="span" variant="caption" tone="muted">Thumbnail concepts</Text>
      {concepts.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {concepts.map((t) => (
            <div key={t.id} className="flex flex-col gap-1.5">
              <ThumbnailSketch text={t.text} />
              <div className="flex items-start gap-1">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <EditableText label="Thumbnail text" value={t.text} size="small" onCommit={(text) => (text.trim() ? set(t.id, { text: text.trim() }) : remove(t))} />
                  <EditableText label="Why it works" value={t.why} placeholder="Why it works" size="caption" tone="muted" onCommit={(why) => set(t.id, { why: why.trim() })} />
                </div>
                <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove the concept "${t.text}"`} onClick={() => remove(t)} />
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
          save([...concepts, { id: crypto.randomUUID(), text: adding.trim(), why: '' }]);
          setAdding('');
        }}
      >
        <div className="min-w-0 flex-1"><Input aria-label="Add a thumbnail concept" placeholder="Words on the thumbnail" value={adding} onChange={(e) => setAdding(e.target.value)} /></div>
        <Button type="submit" size="sm" icon={Plus} disabled={!adding.trim()}>Add a concept</Button>
      </form>
    </div>
  );
}
