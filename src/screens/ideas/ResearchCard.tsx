import { Check, Circle } from 'lucide-react';
import type { ResearchProgress } from '../../api/types';
import { Button, Card, Progress, Text } from '../../ui';

/** While research runs: pages read so far, sources ticking, and Stop. */
export function ResearchCard({ progress, onStop, stopping }: { progress: ResearchProgress; onStop: () => void; stopping: boolean }) {
  const done = progress.sources.filter((s) => s.done).length;
  return (
    <Card>
      <div className="flex flex-col gap-3" aria-live="polite">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <Text variant="caption" tone="muted">Researching</Text>
            <Text variant="card">{progress.question}</Text>
          </div>
          <Button size="sm" onClick={onStop} disabled={stopping}>{stopping ? 'Stopping…' : 'Stop'}</Button>
        </div>
        <Progress label="Sources read" value={done / Math.max(1, progress.sources.length)} />
        <Text variant="caption" tone="muted" mono>{progress.pagesRead} pages read · {done} of {progress.sources.length} sources</Text>
        <ul className="flex flex-col gap-1">
          {progress.sources.map((s) => (
            <li key={s.name} className="flex items-center gap-2">
              {s.done ? <Check size={14} className="text-ok" aria-label="Read" /> : <Circle size={14} className="text-ink-4" aria-label="Not read yet" />}
              <Text as="span" variant="small" tone={s.done ? 'default' : 'muted'}>{s.name}</Text>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
