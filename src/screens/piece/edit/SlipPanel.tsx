import { useState } from 'react';
import { fmtDay } from '../../../domain/dates';
import type { Slip } from '../../../domain/slips';
import { useResolveSlip } from '../../../hooks/useDb';
import { Button, DecisionCard, DecisionGroup, Panel, Text } from '../../../ui';

/**
 * A task that blocks a deadline went overdue. The options say what each one costs.
 * Nothing changes until the user picks one and presses Do this; the agent's receipt goes in the panel.
 */
export function SlipPanel({ slip }: { slip: Slip }) {
  const resolve = useResolveSlip();
  const [pick, setPick] = useState(slip.options[0]?.id ?? '');
  const [later, setLater] = useState(false);
  const [error, setError] = useState<string>();

  if (later) {
    return (
      <Panel>
        <div className="flex items-center justify-between gap-3">
          <Text variant="small" tone="secondary">I'll ask again tonight about "{slip.title}". Nothing has changed.</Text>
          <Button size="sm" variant="ghost" onClick={() => setLater(false)}>Decide now</Button>
        </div>
      </Panel>
    );
  }
  return (
    <Panel>
      <div className="flex flex-col gap-4">
        <DecisionGroup legend={`"${slip.title}" is overdue, and it blocks the export on ${fmtDay(slip.blockDate)}. What should happen?`}>
          {slip.options.map((o) => (
            <DecisionCard key={o.id} name={`slip-${slip.id}`} value={o.id} checked={pick === o.id} onChange={setPick} title={o.title} consequence={o.consequence} />
          ))}
        </DecisionGroup>
        {error && <Text variant="small" tone="secondary">{error}</Text>}
        <div className="flex gap-2">
          <Button variant="primary" disabled={!pick || resolve.isPending} onClick={() => resolve.mutate({ slipId: slip.id, optionId: pick }, { onError: (e) => setError(e.message) })}>Do this</Button>
          <Button variant="ghost" onClick={() => setLater(true)}>Ask me tonight</Button>
        </div>
      </div>
    </Panel>
  );
}
