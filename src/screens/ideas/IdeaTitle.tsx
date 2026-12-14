import type { Idea } from '../../domain/types';
import { useUpdateIdea } from '../../hooks/useIdeas';
import { EditableText } from '../../ui';

/** The idea's working title, edited in place. An empty title is not saved. */
export function IdeaTitle({ idea }: { idea: Idea }) {
  const update = useUpdateIdea();
  return <EditableText key={idea.title} label="Working title" value={idea.title} size="page" onCommit={(title) => title.trim() && update.mutate({ id: idea.id, patch: { title } })} />;
}
