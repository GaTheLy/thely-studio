import { useState } from 'react';
import { Link } from 'react-router';
import { useDb } from '../hooks/useDb';
import { FormatIcon, Input, Section, Skeleton, Text } from '../ui';

const ROW = 'flex min-h-11 w-full items-center gap-2 rounded-control px-2 text-left text-body text-ink hover:bg-hover';
const to = (thread: string) => `/m/agent/${encodeURIComponent(thread)}`;

/** New chat, in the + sheet: what it's about picks the thread, and the chat opens there. */
export function NewChatSheet() {
  const db = useDb();
  const [q, setQ] = useState('');
  if (!db.data) return <Skeleton rows={4} label="Loading" />;
  const ideas = Object.values(db.data.ideas).filter((i) => i.title.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // ponytail: pieces carry no created time, so the latest publish date stands in for newest; add createdAt to Piece if that's wrong.
  const pieces = Object.values(db.data.pieces).sort((a, b) => (b.targetDate ?? '').localeCompare(a.targetDate ?? ''));

  return (
    <div className="flex flex-col gap-5">
      <Text variant="small" tone="secondary">What's it about?</Text>
      <ul className="flex flex-col">
        <li><Link className={ROW} to={to('ideas')}>Your ideas</Link></li>
        <li><Link className={ROW} to={to('board')}>Your week</Link></li>
      </ul>
      <Section title="An idea">
        <Input aria-label="Find an idea" placeholder="Find an idea" value={q} onChange={(e) => setQ(e.target.value)} />
        {ideas.length === 0 ? <Text variant="small" tone="muted">{q.trim() ? 'No idea matches that.' : 'No ideas yet.'}</Text> : (
          <ul className="flex flex-col">
            {ideas.map((i) => <li key={i.id}><Link className={ROW} to={to(`idea:${i.id}`)}><span className="truncate">{i.title}</span></Link></li>)}
          </ul>
        )}
      </Section>
      <Section title="A piece">
        {pieces.length === 0 ? <Text variant="small" tone="muted">No pieces yet. They're made from ideas.</Text> : (
          <ul className="flex flex-col">
            {pieces.map((p) => <li key={p.id}><Link className={ROW} to={to(`piece:${p.id}`)}><FormatIcon format={p.format} /><span className="truncate">{p.title}</span></Link></li>)}
          </ul>
        )}
      </Section>
    </div>
  );
}
