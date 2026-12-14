import { useState } from 'react';
import { timePart } from '../domain/dates';
import { recentCaptures } from '../domain/phone';
import { useDb } from '../hooks/useDb';
import { useCreateIdea } from '../hooks/useIdeas';
import { useSimulatedVoice } from '../hooks/useSimulatedVoice';
import { Button, ListGroup, LoadError, MicButton, Section, Skeleton, Text, Textarea } from '../ui';

/** Capture: type an idea or talk it out. Either way it's a new idea in Ideas, nothing more. */
export function CaptureForm() {
  const db = useDb();
  const create = useCreateIdea();
  const [text, setText] = useState('');
  const voice = useSimulatedVoice();
  const [saved, setSaved] = useState<string>();
  const add = () => {
    const title = text.trim();
    if (!title) return;
    create.mutate({ title, fromPhone: true }, { onSuccess: () => { setSaved(title); setText(''); } });
  };
  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={5} label="Loading" />;
  const recent = recentCaptures(db.data);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Textarea data-autofocus aria-label="Your idea" rows={3} value={text} placeholder="What's the idea?" onChange={(e) => setText(e.target.value)} />
        <div className="flex gap-2">
          <MicButton voice={voice} onHeard={setText} />
          <span className="flex-1" />
          <Button size="lg" variant="primary" disabled={!text.trim() || create.isPending} onClick={add}>Add idea</Button>
        </div>
        <Text variant="caption" tone="muted">{voice.listening === null ? 'What you say is written out here, so you can fix it before adding.' : "Let go when you're done."}</Text>
        {saved && <Text variant="small" tone="secondary">"{saved}" is in your ideas.</Text>}
      </div>

      <Section title="Recent captures">
        {recent.length === 0 ? <Text variant="small" tone="muted">Ideas you capture here show up on your Mac, in Ideas.</Text> : (
          <ListGroup>
            {recent.map((i) => (
              <div key={i.id} className="flex flex-col gap-0.5">
                <Text variant="small">{i.title}</Text>
                <Text variant="caption" tone="muted">In your ideas · <Text as="span" variant="caption" tone="muted" mono>{timePart(i.createdAt)}</Text></Text>
              </div>
            ))}
          </ListGroup>
        )}
      </Section>
    </div>
  );
}
