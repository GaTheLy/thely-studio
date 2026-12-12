import { insights } from '../../domain/insights';
import type { Db, ISODate } from '../../domain/types';
import { Sheet, Text } from '../../ui';
import { InsightList } from '../shared/InsightList';

/** "What's working lately": patterns from numbers the creator typed in, each with its basis. */
export function WorkingSheet({ db, today, open, onClose }: { db: Db; today: ISODate; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="What's working lately">
      <div className="flex flex-col gap-6">
        <Text variant="small" tone="muted">From the numbers you typed into Results over the last 30 days. I can only see those, so these are patterns, not reasons.</Text>
        <InsightList list={insights(db, today)} onAction={onClose} />
      </div>
    </Sheet>
  );
}
