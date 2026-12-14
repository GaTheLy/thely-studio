import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Db } from '../../domain/types';
import { useDeleteTopic, useUpsertTopic } from '../../hooks/useDb';
import { Button, Chip, EditableText, EmptyState, Section, Table, Td, Text, Th, Tr } from '../../ui';
import { TagEditor } from './TagEditor';
import { TopicDraft, type Draft } from './TopicDraft';

/** What the agent watches each morning: topics in plain words, with the places it looks. New finds land in Ideas > Finds. */
export function TopicsSection({ db }: { db: Db }) {
  const upsert = useUpsertTopic();
  const remove = useDeleteTopic();
  const [editing, setEditing] = useState<string>();
  const [draft, setDraft] = useState<Draft>({ name: '', sources: [] });
  const topics = Object.values(db.topics);

  const add = () => {
    upsert.mutate({ name: draft.name.trim(), sources: draft.sources });
    setDraft({ name: '', sources: [] });
  };

  return (
    <div className="flex flex-col gap-6">
      <Section title="Research topics">
        <Text variant="small" tone="muted">What the agent checks every morning. New finds land in Ideas, under Finds.</Text>
        {topics.length === 0 ? <EmptyState>No topics yet. Add one below, in plain words.</EmptyState> : (
          <Table label="Research topics" head={<><Th>Topic</Th><Th>Where it looks</Th><Th>New this morning</Th><Th><span className="sr-only">Edit</span></Th></>}>
            {topics.map((t) => (
              <Tr key={t.id}>
                <Td><EditableText label="Topic name" size="small" value={t.name} onCommit={(n) => n.trim() && upsert.mutate({ id: t.id, name: n.trim() })} /></Td>
                <Td>
                  {editing === t.id ? (
                    <TagEditor items={t.sources} label={`Add a source to ${t.name}`} addLabel="Add" placeholder="r/Breadit, a blog, a newsletter" onChange={(sources) => upsert.mutate({ id: t.id, name: t.name, sources })} />
                  ) : (
                    <div className="flex flex-wrap gap-1.5">{t.sources.length ? t.sources.map((s) => <Chip key={s}>{s}</Chip>) : <Text as="span" variant="caption" tone="faint">No sources yet</Text>}</div>
                  )}
                </Td>
                <Td mono>{t.newToday}</Td>
                <Td>
                  <span className="flex">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(editing === t.id ? undefined : t.id)}>{editing === t.id ? 'Done' : 'Edit'}</Button>
                    {editing === t.id && <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove ${t.name}`} onClick={() => remove.mutate(t.id)} />}
                  </span>
                </Td>
              </Tr>
            ))}
          </Table>
        )}
        <div className="flex flex-col gap-3 pt-2">
          <TopicDraft value={draft} onChange={setDraft} label="Add a topic" />
          <div><Button disabled={!draft.name.trim()} onClick={add}>Add topic</Button></div>
        </div>
      </Section>
    </div>
  );
}
