import { useState } from 'react';
import type { Db, Idea } from '../../domain/types';
import { useCreateList, useSetIdeaLists } from '../../hooks/useIdeas';
import { useToast } from '../../shell/Toasts';
import { Button, Chip, Input, Select, Text } from '../../ui';

const NEW = '__new';

/** Which lists the idea is filed under. The agent makes lists too; filing is always yours. */
export function IdeaLists({ db, idea }: { db: Db; idea: Idea }) {
  const set = useSetIdeaLists();
  const create = useCreateList();
  const toast = useToast();
  const [naming, setNaming] = useState<string | null>(null);
  const lists = Object.values(db.ideaLists);
  const others = lists.filter((l) => !idea.listIds.includes(l.id));
  const file = (listIds: string[]) => set.mutate({ ideaId: idea.id, listIds }, { onError: (e) => toast({ text: e.message }) });

  return (
    <div className="flex flex-col gap-2">
      <Text as="span" variant="small">Lists</Text>
      <div className="flex flex-wrap items-center gap-2">
        {idea.listIds.map((id) => db.ideaLists[id] && <Chip key={id} onRemove={() => file(idea.listIds.filter((l) => l !== id))}>{db.ideaLists[id].name}</Chip>)}
        {naming === null ? (
          <div className="w-48">
            <Select aria-label="Add to a list" value="" onChange={(e) => (e.target.value === NEW ? setNaming('') : e.target.value && file([...idea.listIds, e.target.value]))}>
              <option value="">Add to a list…</option>
              {others.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              <option value={NEW}>New list…</option>
            </Select>
          </div>
        ) : (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!naming.trim()) return;
              create.mutate(naming, { onSuccess: (id) => { file([...idea.listIds, id]); setNaming(null); }, onError: (err) => toast({ text: err.message }) });
            }}
          >
            <div className="w-48"><Input aria-label="New list name" placeholder="List name" value={naming} autoFocus onChange={(e) => setNaming(e.target.value)} /></div>
            <Button type="submit" size="sm" disabled={!naming.trim() || create.isPending}>Add list</Button>
            <Button size="sm" variant="ghost" onClick={() => setNaming(null)}>Cancel</Button>
          </form>
        )}
      </div>
    </div>
  );
}
