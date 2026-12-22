import { useState } from 'react';
import {
  AgentCaret, Button, CapacityMeter, DecisionCard, DecisionGroup, Progress, Receipt, ReceiptList, Section, Sheet,
  Suggestion, Text, TrackedChange,
} from '../../ui';
import { Demo } from './Demo';

export function KitAgent() {
  const [undone, setUndone] = useState(false);
  const [suggestion, setSuggestion] = useState<'open' | 'accepted' | 'dismissed'>('open');
  const [choice, setChoice] = useState('film');
  const [sheet, setSheet] = useState(false);

  return (
    <>
      <Section title="Agent marks">
        <Demo label="AgentCaret">
          <AgentCaret /><AgentCaret kind="suggested" /><AgentCaret onClick={() => setSheet(true)} />
          <Text variant="small" tone="muted">The third one is a button (opens the change log).</Text>
        </Demo>
        <Demo label="Receipt">
          <div className="flex w-agent flex-col">
            <ReceiptList>
              <Receipt title="The backprop explanation that finally stuck" tool="reschedule" detail="Thu 17 → Fri 18 Dec, 19:00" undone={undone} onUndo={() => setUndone(true)} />
              <Receipt title="Added a LinkedIn teaser" tool="add_output" detail="Thu 17 Dec, 08:30" onOpen={() => undefined} onUndo={() => undefined} />
              <Receipt title="Teaser worded as out Friday" tool="save_draft" detail="LinkedIn teaser caption" undone />
            </ReceiptList>
          </div>
          {undone && <Button size="sm" variant="ghost" onClick={() => setUndone(false)}>Reset demo</Button>}
        </Demo>
        <Demo label="Suggestion">
          <div className="w-100">
            {suggestion === 'open' ? (
              <Suggestion text="Here's the one explanation that stuck." onAccept={() => setSuggestion('accepted')} onDismiss={() => setSuggestion('dismissed')} />
            ) : (
              <div className="flex items-center gap-2">
                <Text variant="small" tone="muted">{suggestion === 'accepted' ? 'Accepted.' : 'Dismissed. Your text is unchanged.'}</Text>
                <Button size="sm" variant="ghost" onClick={() => setSuggestion('open')}>Reset demo</Button>
              </div>
            )}
          </div>
        </Demo>
        <Demo label="TrackedChange">
          <div className="max-w-doc">
            <Text variant="reading">
              I tried every backprop explanation <TrackedChange kind="delete">on the whole internet for a year</TrackedChange>{' '}
              <TrackedChange kind="insert">for twelve months</TrackedChange>. This is the one that stuck.
            </Text>
          </div>
        </Demo>
      </Section>

      <Section title="Meters">
        <Demo label="CapacityMeter"><CapacityMeter planned={11} available={12} /><CapacityMeter planned={12} available={12} /></Demo>
        <Demo label="CapacityMeter, over"><CapacityMeter planned={13} available={12} /></Demo>
        <Demo label="CapacityMeter, over, in the agent's overload preview"><CapacityMeter planned={15.5} available={12} preview /></Demo>
        <Demo label="Progress">
          <div className="flex w-60 flex-col gap-3">
            <Progress label="Pages read" value={0} />
            <Progress label="Pages read" value={0.4} />
            <Progress label="Pages read" value={1} />
          </div>
        </Demo>
      </Section>

      <Section title="Decisions and sheets">
        <div className="max-w-ideas">
          <DecisionGroup legend="The B-roll for the backprop explanation is overdue. What should happen?">
            <DecisionCard name="kit-slip" value="film" checked={choice === 'film'} onChange={setChoice} title="Film Tue 15 at 07:00" consequence="Export still makes Thu 17." />
            <DecisionCard name="kit-slip" value="stock" checked={choice === 'stock'} onChange={setChoice} title="Use stock footage" consequence="Nothing moves. Two shots use stock clips." />
            <DecisionCard name="kit-slip" value="move" checked={choice === 'move'} onChange={setChoice} title="Move the video to Sun 20" consequence="Its other posts move with it." />
          </DecisionGroup>
          <div className="mt-4 flex gap-2">
            <Button variant="primary">Do this</Button>
            <Button variant="ghost">Ask me tonight</Button>
          </div>
        </div>
        <Demo label="Sheet">
          <Button onClick={() => setSheet(true)}>Open change log</Button>
        </Demo>
        <Sheet open={sheet} onClose={() => setSheet(false)} title="Agent changes today">
          <ReceiptList>
            <Receipt title="The backprop explanation that finally stuck" tool="reschedule" detail="Thu 17 → Fri 18 Dec, 19:00" onUndo={() => undefined} />
            <Receipt title="Added a LinkedIn teaser" tool="add_output" detail="Thu 17 Dec, 08:30" onUndo={() => undefined} />
          </ReceiptList>
        </Sheet>
      </Section>
    </>
  );
}
