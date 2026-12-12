import { insights } from '../../domain/insights';
import type { Db, ISODate } from '../../domain/types';
import { LinkButton, Progress, Sheet, Text } from '../../ui';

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
