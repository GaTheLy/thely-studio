import type { Insight } from '../../domain/types';
import { LinkButton, Progress, Text } from '../../ui';

/** "What's working": each insight with its basis, a small bar comparison and an action. */
export function InsightList({ list, onAction }: { list: Insight[]; onAction?: () => void }) {
  return (
    <div className="flex flex-col gap-6">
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
            {i.action && <div><LinkButton size="sm" to={i.action.to} onClick={onAction}>{i.action.label}</LinkButton></div>}
          </section>
        );
      })}
    </div>
  );
}
