import { useState } from 'react';
import { fmtDay } from '../../domain/dates';
import { useDb, useSendMessage } from '../../hooks/useDb';
import { Button, Chip, EmptyState, ListGroup, Skeleton, Text } from '../../ui';
import { IdeasHeader } from './IdeasHeader';
import { NewIdeaSheet, type NewIdeaInitial } from './NewIdeaSheet';

/** Every find and research brief. "Make it an idea" opens New idea with the find filled in; "Talk about this" asks the agent. */
export function FindsScreen() {
  const db = useDb();
  const send = useSendMessage();
  const [from, setFrom] = useState<NewIdeaInitial>();
  if (!db.data) return <Skeleton rows={8} label="Loading finds" />;
  const data = db.data;
  const used = new Set(Object.values(data.ideas).flatMap((i) => i.findIds));
  const finds = Object.values(data.finds).sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  return (
    <div className="flex flex-col gap-6">
      <IdeasHeader db={data} />
      {finds.length === 0 ? (
        <EmptyState>No finds yet. Finds from your research topics arrive each morning, and briefs you ask for land here too.</EmptyState>
      ) : (
        <ListGroup>
          {finds.map((f) => (
            <div key={f.id} className="flex items-start gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Text variant="caption" tone="muted" mono>{f.kind === 'brief' ? `Brief · ${f.sourceCount} sources` : f.source} · {fmtDay(f.savedAt.slice(0, 10))}</Text>
                <Text variant="small">{f.title}</Text>
                <Text variant="caption" tone="muted">{f.why}</Text>
              </div>
              {used.has(f.id) ? (
                <Chip>Already an idea</Chip>
              ) : (
                f.kind === 'find' && (
                  <Button size="sm" onClick={() => setFrom({ title: f.title, fromFindId: f.id })}>
                    Make it an idea
                  </Button>
                )
              )}
              <Button size="sm" variant="ghost" onClick={() => send.mutate({ thread: 'ideas', text: `Tell me about "${f.title}"` })}>Talk about this</Button>
            </div>
          ))}
        </ListGroup>
      )}
      <NewIdeaSheet db={data} open={Boolean(from)} initial={from} onClose={() => setFrom(undefined)} />
    </div>
  );
}
