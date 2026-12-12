import { useNavigate } from 'react-router';
import { fmtDay } from '../../domain/dates';
import { useCreateIdea, useDb, useSendMessage } from '../../hooks/useDb';
import { Button, Chip, EmptyState, ListGroup, Skeleton, Text } from '../../ui';
import { IdeasHeader } from './IdeasHeader';

/** Every find and brief. A find becomes an idea in one click; "Talk about this" asks the agent. */
export function InboxScreen() {
  const db = useDb();
  const create = useCreateIdea();
  const send = useSendMessage();
  const navigate = useNavigate();
  if (!db.data) return <Skeleton rows={8} label="Loading the inbox" />;
  const data = db.data;
  const used = new Set(Object.values(data.ideas).flatMap((i) => i.findIds));
  const finds = Object.values(data.finds).sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  return (
    <div className="flex flex-col gap-6">
      <IdeasHeader db={data} />
      {finds.length === 0 ? (
        <EmptyState>Your inbox is empty. Finds from your research topics arrive each morning, and briefs you ask for land here too.</EmptyState>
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
                  <Button size="sm" onClick={() => create.mutate({ title: f.title, format: 'short', fromFindId: f.id }, { onSuccess: (id) => navigate(`/ideas/${id}`) })}>
                    Make it an idea
                  </Button>
                )
              )}
              <Button size="sm" variant="ghost" onClick={() => send.mutate({ thread: 'ideas', text: `Tell me about "${f.title}"` })}>Talk about this</Button>
            </div>
          ))}
        </ListGroup>
      )}
    </div>
  );
}
