import type { Db, ISODate } from '../../domain/types';
import { Button, Card, EmptyState, Section, Text } from '../../ui';

/** "New this morning": the top finds, each with a reason CDE can back up. */
export function FindsSection({ db, today, onTalk }: { db: Db; today: ISODate; onTalk: (title: string) => void }) {
  const fresh = Object.values(db.finds).filter((f) => f.kind === 'find' && f.savedAt.startsWith(today));
  const topicName = (id?: string) => (id ? db.topics[id]?.name : undefined);
  return (
    <Section title="New this morning">
      {fresh.length === 0 ? (
        <EmptyState>New finds from your research topics appear here each morning. Add a topic in Workspace to start.</EmptyState>
      ) : (
        <div className="flex flex-col gap-2">
          {fresh.slice(0, 3).map((f) => (
            <Card key={f.id}>
              <div className="flex items-start gap-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Text variant="caption" tone="muted" mono>{f.source}{topicName(f.topicId) ? ` · ${topicName(f.topicId)}` : ''}</Text>
                  <Text variant="card">{f.title}</Text>
                  <Text variant="small" tone="secondary">{f.why}</Text>
                </div>
                <Button size="sm" onClick={() => onTalk(f.title)}>Talk about this</Button>
              </div>
            </Card>
          ))}
          {fresh.length > 3 && <Text variant="small" tone="muted">{fresh.length - 3} more in your inbox.</Text>}
        </div>
      )}
    </Section>
  );
}
