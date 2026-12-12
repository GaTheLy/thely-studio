import { useState } from 'react';
import type { ChatChoice } from '../../domain/types';
import { Button, CapacityMeter, DecisionCard, DecisionGroup, Text } from '../../ui';

/** The agent's overload preview: how far over, and choices. Nothing changes until "Do this". */
export function OverloadChoice({ choice, onChoose, busy }: { choice: ChatChoice; onChoose: (optionId: string) => void; busy: boolean }) {
  const [picked, setPicked] = useState(choice.options[0]?.id ?? 'anyway');
  if (choice.resolved) {
    const label = choice.resolved === 'dismissed' ? 'Not now' : choice.options.find((o) => o.id === choice.resolved)?.title;
    return <Text variant="small" tone="muted">You chose: {label}.</Text>;
  }
  return (
    <div className="flex flex-col gap-3">
      <CapacityMeter planned={choice.plannedAfter} available={choice.available} preview />
      <DecisionGroup legend={`Adding "${choice.idea.title}"`}>
        {choice.options.map((o) => (
          <DecisionCard key={o.id} name={`choice-${choice.planId}`} value={o.id} checked={picked === o.id} onChange={(v) => setPicked(v as typeof picked)} title={o.title} consequence={o.consequence} />
        ))}
      </DecisionGroup>
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => onChoose(picked)} disabled={busy}>Do this</Button>
        <Button variant="ghost" onClick={() => onChoose('dismissed')} disabled={busy}>Not now</Button>
      </div>
    </div>
  );
}
