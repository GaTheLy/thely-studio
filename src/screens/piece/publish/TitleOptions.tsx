import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Output } from '../../../domain/types';
import { useUpdateOutput } from '../../../hooks/useDb';
import { useToast } from '../../../shell/Toasts';
import { Button, EditableText, Input, Radio, Text } from '../../../ui';

/**
 * Titles (or LinkedIn headlines) to pick from. The agent can suggest some; every one can be edited or
 * removed (with Undo), and you can add your own. Editing the picked one changes the post's title too.
 */
export function TitleOptions({ output: o, noun }: { output: Output; noun: 'title' | 'headline' }) {
  const update = useUpdateOutput();
  const toast = useToast();
  const [adding, setAdding] = useState('');
  const options = o.titleOptions ?? [];
  const save = (titleOptions: string[], title?: string) => update.mutate({ id: o.id, patch: { titleOptions, ...(title === undefined ? {} : { title }) } });
  const remove = (t: string) => {
    save(options.filter((x) => x !== t));
    toast({ text: `Removed the ${noun} "${t}".`, undo: () => save(options) });
  };
  const edit = (t: string, next: string) => {
    if (!next) remove(t);
    else if (next !== t && !options.includes(next)) save(options.map((x) => (x === t ? next : x)), o.title === t ? next : undefined);
  };

  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="pb-1"><Text as="span" variant="caption" tone="muted">{noun === 'title' ? 'Title options' : 'Headline options'}</Text></legend>
      {options.map((t) => (
        <div key={t} className="flex items-center gap-2">
          <Radio name={`title-${o.id}`} aria-label={`Use "${t}"`} checked={o.title === t} onChange={() => update.mutate({ id: o.id, patch: { title: t } })} label="" />
          <div className="min-w-0 flex-1"><EditableText label={`Edit the ${noun} "${t}"`} value={t} size="small" onCommit={(text) => edit(t, text.trim())} /></div>
          <Text as="span" variant="caption" tone="faint" mono>{t.length}</Text>
          <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove the ${noun} "${t}"`} onClick={() => remove(t)} />
        </div>
      ))}
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const text = adding.trim();
          if (text && !options.includes(text)) save([...options, text]);
          setAdding('');
        }}
      >
        <div className="min-w-0 flex-1"><Input aria-label={`Add a ${noun} option`} placeholder={`Another ${noun} to choose from`} value={adding} onChange={(e) => setAdding(e.target.value)} /></div>
        <Button type="submit" size="sm" icon={Plus} disabled={!adding.trim()}>Add an option</Button>
      </form>
    </fieldset>
  );
}
