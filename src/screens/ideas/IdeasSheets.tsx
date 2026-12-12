import { fmtDay } from '../../domain/dates';
import { insights } from '../../domain/insights';
import type { Db, ISODate } from '../../domain/types';
import { Button, EmptyState, LinkButton, ListGroup, Progress, Sheet, Text } from '../../ui';

/** The inbox: every find and brief. With `onAdd`, each can go into the draft plan. */
export function InboxSheet({ db, open, onClose, onTalk, onAdd }: { db: Db; open: boolean; onClose: () => void; onTalk: (title: string) => void; onAdd?: (findId: string) => void }) {
  const finds = Object.values(db.finds).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  return (
    <Sheet open={open} onClose={onClose} title={onAdd ? 'Add an idea from your inbox' : `Inbox · ${finds.length}`}>
      {finds.length === 0 ? (
        <EmptyState>Your inbox is empty. Finds from your research topics and briefs you ask for land here.</EmptyState>
      ) : (
        <ListGroup>
          {finds.map((f) => (
            <div key={f.id} className="flex items-start gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Text variant="caption" tone="muted" mono>{f.kind === 'brief' ? 'Brief' : f.source}</Text>
                <Text variant="small">{f.title}</Text>
                <Text variant="caption" tone="muted">{f.why}</Text>
              </div>
              {onAdd ? (
                <Button size="sm" onClick={() => onAdd(f.id)}>Add</Button>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => onTalk(f.title)}>Talk about this</Button>
              )}
            </div>
          ))}
        </ListGroup>
      )}
    </Sheet>
  );
}

/** Past sessions: the plans made in Ideas so far. */
export function PastSessionsSheet({ db, open, onClose }: { db: Db; open: boolean; onClose: () => void }) {
  const plans = Object.values(db.plans).reverse();
  return (
    <Sheet open={open} onClose={onClose} title="Past sessions">
      {plans.length === 0 ? (
        <EmptyState>No sessions yet. Each plan you make in Ideas shows up here.</EmptyState>
      ) : (
        <ListGroup>
          {plans.map((p) => (
            <div key={p.id} className="flex flex-col gap-0.5">
              <Text variant="small">Plan for the week of {fmtDay(p.weekStart, true)}</Text>
              <Text variant="caption" tone="muted" mono>{p.status} · v{p.version} · {p.slots.length} pieces</Text>
            </div>
          ))}
        </ListGroup>
      )}
    </Sheet>
  );
}

/** "What's working lately": patterns from numbers the creator typed in, each with its basis. */
export function WorkingSheet({ db, today, open, onClose }: { db: Db; today: ISODate; open: boolean; onClose: () => void }) {
  const list = insights(db, today);
  return (
    <Sheet open={open} onClose={onClose} title="What's working lately">
      <div className="flex flex-col gap-6">
        <Text variant="small" tone="muted">From the numbers you typed into Results over the last 30 days. I can only see those, so these are patterns, not reasons.</Text>
        {list.map((i) => {
          const max = Math.max(...i.bars.map((b) => b.value), 1);
          return (
            <section key={i.id} className="flex flex-col gap-2">
              <Text variant="card">{i.title}</Text>
              <Text variant="caption" tone="muted" mono>Based on {i.basis}</Text>
              {i.bars.map((b) => (
                <div key={b.label} className="flex flex-col gap-1">
                  <div className="flex justify-between"><Text as="span" variant="caption" tone={b.strong ? 'default' : 'muted'}>{b.label}</Text><Text as="span" variant="caption" tone="muted" mono>{b.value}</Text></div>
                  <Progress label={b.label} value={b.value / max} />
                </div>
              ))}
              {i.action && <div><LinkButton size="sm" to={i.action.to} onClick={onClose}>{i.action.label}</LinkButton></div>}
            </section>
          );
        })}
      </div>
    </Sheet>
  );
}
