import { useState } from 'react';
import type { ChatChoice, PlacementOption } from '../../domain/types';
import { Button, DecisionCard, DecisionGroup, Text } from '../../ui';
import { WeekMeters } from './WeekMeters';

/** The agent's overload preview: each week it touches and how full, and choices. Nothing is made until "Do this". */
export function OverloadChoice({ choice, onChoose, busy }: { choice: Extract<ChatChoice, { kind: 'overload' }>; onChoose: (optionId: PlacementOption['id'] | 'dismissed') => void; busy: boolean }) {
  const [picked, setPicked] = useState<PlacementOption['id']>(choice.options[0]?.id ?? 'anyway');
  if (choice.resolved) {
    // Closed because its idea was made or removed meanwhile: nothing was made, whatever was picked.
    if (choice.made === 0) return <Text variant="small" tone="muted">Nothing was made.</Text>;
    const label = choice.resolved === 'dismissed' ? 'Not now' : choice.options.find((o) => o.id === choice.resolved)?.title;
    return <Text variant="small" tone="muted">You chose: {label}.</Text>;
  }
  return (
    <div className="flex flex-col gap-3">
      <WeekMeters weeks={choice.weeks} />
      <DecisionGroup legend={`Making "${choice.request.title}"`}>
        {choice.options.map((o) => (
          <DecisionCard key={o.id} name={`choice-${choice.ideaId}`} value={o.id} checked={picked === o.id} onChange={(v) => setPicked(v as typeof picked)} title={o.title} consequence={o.consequence} />
        ))}
      </DecisionGroup>
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => onChoose(picked)} disabled={busy}>Do this</Button>
        <Button variant="ghost" onClick={() => onChoose('dismissed')} disabled={busy}>Not now</Button>
      </div>
    </div>
  );
}
