import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Db, Settings } from '../../domain/types';
import { useDeleteTopic, useUpdateSettings, useUpsertTopic } from '../../hooks/useDb';
import { Button, Chip, EditableText, EmptyState, Field, Section, Select, Table, Td, Text, Th, Tr } from '../../ui';
import { TagEditor } from './TagEditor';
import { TopicDraft, type Draft } from './TopicDraft';

const EVERY: Record<Settings['researchEvery'], string> = { morning: 'Every morning', twice: 'Morning and evening', weekly: 'Once a week, on Monday' };

/** What the agent watches each morning: topics in plain words, with the places it looks. */
export function TopicsTab({ db }: { db: Db }) {
  const upsert = useUpsertTopic();
  const remove = useDeleteTopic();
  const settings = useUpdateSettings();
  const [editing, setEditing] = useState<string>();
  const [draft, setDraft] = useState<Draft>({ name: '', sources: [] });
  const topics = Object.values(db.topics);

  const add = () => {
    upsert.mutate({ name: draft.name.trim(), sources: draft.sources });
    setDraft({ name: '', sources: [] });
  };

  return (
    <div className="flex max-w-ideas flex-col gap-10">
      <Section title="Research topics">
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
      </Section>

      <Section title="Add a topic">
        <TopicDraft value={draft} onChange={setDraft} />
        <div><Button variant="primary" disabled={!draft.name.trim()} onClick={add}>Add topic</Button></div>
      </Section>

      <Section title="How often">
        <div className="w-72">
          <Field label="Check sources">
            <Select value={db.settings.researchEvery} onChange={(e) => settings.mutate({ researchEvery: e.target.value as Settings['researchEvery'] })}>
              {(Object.keys(EVERY) as Settings['researchEvery'][]).map((k) => <option key={k} value={k}>{EVERY[k]}</option>)}
            </Select>
          </Field>
        </div>
      </Section>
    </div>
  );
}
