import { useState } from 'react';
import type { Find } from '../../domain/types';
import { Button, Card, Popover, Text } from '../../ui';

/** A research brief: findings with source counts, and what to do next. */
/** `onPlan` is offered in the idea bank's thread; inside an idea, the brief has already gone onto it. */
export function BriefCard({ brief, onPlan }: { brief: Find; onPlan?: () => void }) {
  const [sourcesAt, setSourcesAt] = useState<HTMLElement | null>(null);
  const [kept, setKept] = useState(false);
  return (
    <Card>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <Text variant="caption" tone="muted" mono>Brief · {brief.sourceCount} sources</Text>
          <Text variant="card">{brief.title}</Text>
        </div>
        <ul className="flex flex-col gap-2">
          {brief.findings?.map((f) => (
            <li key={f.text} className="flex items-baseline justify-between gap-4">
              <Text as="span">{f.text}</Text>
              <span className="shrink-0"><Text as="span" variant="caption" tone="muted" mono>{f.sourceCount} {f.sourceCount === 1 ? 'source' : 'sources'}</Text></span>
            </li>
          ))}
        </ul>
        <Text variant="caption" tone="muted">TheLy keeps a short summary and the link, never the full page.</Text>
        {kept ? (
          <Text variant="small" tone="muted">Kept in Finds.</Text>
        ) : (
          <div className="flex flex-wrap gap-2">
            {onPlan && <Button size="sm" variant="primary" onClick={onPlan}>Fill my week around this</Button>}
            <Button size="sm" onClick={(e) => setSourcesAt(e.currentTarget)}>Open sources</Button>
            <Button size="sm" variant="ghost" onClick={() => setKept(true)}>Keep in Finds only</Button>
          </div>
        )}
      </div>
      {sourcesAt && (
        <Popover anchor={sourcesAt} title="Sources" onClose={() => setSourcesAt(null)}>
          {brief.sources?.map((s) => <Text key={s} variant="small">{s}</Text>)}
        </Popover>
      )}
    </Card>
  );
}
