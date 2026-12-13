import type { Db, Idea } from '../../domain/types';
import { useCreateList, useSetIdeaLists } from '../../hooks/useIdeas';
import { useToast } from '../../shell/Toasts';
import { TagInput } from '../../ui';

/** Which lists the idea is filed under, as tags: pick one, or type a new name to make a list. Filing is always yours. */
export function IdeaLists({ db, idea }: { db: Db; idea: Idea }) {
  const set = useSetIdeaLists();
  const create = useCreateList();
  const toast = useToast();
  const fail = (e: Error) => toast({ text: e.message });
  const file = (listIds: string[]) => set.mutate({ ideaId: idea.id, listIds }, { onError: fail });
  const lists = Object.values(db.ideaLists).map((l) => ({ id: l.id, label: l.name }));

  return (
    <TagInput
      label="Lists"
      placeholder="Add to a list…"
      values={idea.listIds.flatMap((id) => lists.filter((l) => l.id === id))}
      options={lists}
      onAdd={(id) => file([...idea.listIds, id])}
      onRemove={(id) => file(idea.listIds.filter((l) => l !== id))}
      onCreate={(name) => create.mutate(name, { onSuccess: (id) => file([...idea.listIds, id]), onError: fail })}
    />
  );
}
