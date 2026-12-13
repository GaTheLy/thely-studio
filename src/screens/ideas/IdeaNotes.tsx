import { useState } from 'react';
import type { Idea } from '../../domain/types';
import { useUpdateIdea } from '../../hooks/useIdeas';
import { Field, Textarea } from '../../ui';

/** The creator's own notes on the idea. Saved when you leave the field. The agent never writes here. */
export function IdeaNotes({ idea }: { idea: Idea }) {
  const update = useUpdateIdea();
  const [draft, setDraft] = useState(idea.notes);
  return (
    <Field label="Notes" hint="Only you write here. They show on every piece made from this idea.">
      <Textarea
        rows={4}
        value={draft}
        placeholder="Angles, what you want to say, who it's for"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => draft !== idea.notes && update.mutate({ id: idea.id, patch: { notes: draft } })}
      />
    </Field>
  );
}
