import { Link } from 'react-router';
import { fmtDay } from '../../domain/dates';
import { useDb } from '../../hooks/useDb';
import { Chip, EmptyState, ListGroup, Skeleton, Text } from '../../ui';
import { IdeasHeader } from './IdeasHeader';

const STATUS = { draft: 'Draft', approved: 'Approved', discarded: 'Discarded' } as const;

/** Drafts and approved plans, newest first. */
export function PlansScreen() {
  const db = useDb();
  if (!db.data) return <Skeleton rows={6} label="Loading plans" />;
  const plans = Object.values(db.data.plans).reverse();
  return (
    <div className="flex flex-col gap-6">
      <IdeasHeader db={db.data} />
      {plans.length === 0 ? (
        <EmptyState>No plans yet. Ask the agent to plan next week, or add an idea to a plan from its page.</EmptyState>
      ) : (
        <ListGroup>
          {plans.map((p) => (
            <Link key={p.id} to={`/ideas/plans/${p.id}`} className="flex items-center gap-3 rounded-tag">
              <div className="flex min-w-0 flex-1 flex-col">
                <Text variant="small">Plan for the week of {fmtDay(p.weekStart, true)}</Text>
                <Text variant="caption" tone="muted" mono>{p.slots.length} posts · v{p.version}</Text>
              </div>
              <Chip>{STATUS[p.status]}</Chip>
            </Link>
          ))}
        </ListGroup>
      )}
    </div>
  );
}
