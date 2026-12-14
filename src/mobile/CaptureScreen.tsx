import { Mic, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { timePart } from '../domain/dates';
import { useDb } from '../hooks/useDb';
import { useCreateIdea } from '../hooks/useIdeas';
import { Button, ListGroup, Section, Skeleton, Text, Textarea } from '../ui';

// What the simulated voice note "hears", in turn. The real app transcribes on the phone.
const HEARD = [
  "A desk lamp that doesn't glare on camera",
  'What I stopped buying for my desk this year',
  'Three things I do before every shoot',
];

/** Capture: type an idea or talk it out. Either way it's a new idea in Ideas, nothing more. */
export function CaptureScreen() {
  const db = useDb();
  const create = useCreateIdea();
  const [text, setText] = useState('');
  const [listening, setListening] = useState<number | null>(null);
  const [heard, setHeard] = useState(0);
  const [saved, setSaved] = useState<string>();

  // While "listening", count the seconds, like a recording would.
  useEffect(() => {
    if (listening === null) return;
    const t = setInterval(() => setListening((s) => (s === null ? s : s + 1)), 1000);
    return () => clearInterval(t);
  }, [listening]);

  const stop = () => {
    if (listening === null) return;
    setListening(null);
    setText(HEARD[heard % HEARD.length] ?? '');
    setHeard(heard + 1);
  };
  const add = () => {
    const title = text.trim();
    if (!title) return;
    create.mutate({ title, fromPhone: true }, { onSuccess: () => { setSaved(title); setText(''); } });
  };
  if (!db.data) return <Skeleton rows={5} label="Loading" />;
  const recent = Object.values(db.data.ideas).filter((i) => i.fromPhone).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);

  return (
    <div className="flex flex-col gap-6">
      <Text as="h1" variant="section">Capture</Text>
      <div className="flex flex-col gap-3">
        <Textarea aria-label="Your idea" rows={3} value={text} placeholder="What's the idea?" onChange={(e) => setText(e.target.value)} />
        <div className="flex gap-2">
          <Button
            size="lg"
            icon={listening === null ? Mic : Square}
            aria-pressed={listening !== null}
            // Hold to talk with a finger; a tap (or Enter) starts and a second one stops, for keyboards.
            onPointerDown={() => listening === null && setListening(0)}
            onPointerUp={stop}
            onClick={(e) => {
              if (e.detail !== 0) return;
              if (listening === null) setListening(0);
              else stop();
            }}
          >
            {listening === null ? 'Hold to talk' : `Listening… 0:${String(listening).padStart(2, '0')}`}
          </Button>
          <span className="flex-1" />
          <Button size="lg" variant="primary" disabled={!text.trim() || create.isPending} onClick={add}>Add idea</Button>
        </div>
        <Text variant="caption" tone="muted">{listening === null ? 'What you say is written out here, so you can fix it before adding.' : "Let go when you're done."}</Text>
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
      <Text variant="caption" tone="muted">Saving a link instead? Share it to CDE from any app, or <Link to="/m/share" className="rounded-tag text-ink underline">paste it here</Link>.</Text>
    </div>
  );
}
