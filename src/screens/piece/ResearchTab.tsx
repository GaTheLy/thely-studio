import { fmtDay } from '../../domain/dates';
import type { Db, Piece } from '../../domain/types';
import { EmptyState, ListGroup, Section, Text } from '../../ui';

/** What the piece came from: its finds and briefs, and its idea's sources. Only what CDE saved. */
export function ResearchTab({ db, piece }: { db: Db; piece: Piece }) {
  const finds = piece.findIds.flatMap((f) => db.finds[f] ?? []);
  const idea = piece.ideaId ? db.ideas[piece.ideaId] : undefined;
  const sources = idea?.brief.sources ?? [];
  const reading = idea?.brief.learnFrom ?? [];
  if (!finds.length && !sources.length && !reading.length) return <EmptyState>No research is attached to this piece. Its idea's finds, sources and reading show up here.</EmptyState>;
  return (
    <div className="flex max-w-doc flex-col gap-8">
      {finds.length > 0 && (
        <Section title="Finds and briefs">
          <ListGroup>
            {finds.map((f) => (
              <div key={f.id} className="flex flex-col gap-0.5">
                <Text variant="small">{f.title}</Text>
                <Text variant="caption" tone="muted">{f.why}</Text>
                <Text variant="caption" tone="muted" mono>{f.source} · {fmtDay(f.savedAt.slice(0, 10))}</Text>
              </div>
            ))}
          </ListGroup>
        </Section>
      )}
      {reading.length > 0 && (
        <Section title="Learn from">
          <ListGroup>
            {reading.map((l) => (
              <div key={l.id} className="flex flex-col gap-0.5">
                <Text variant="small" tone={l.done ? 'muted' : 'default'}>{l.title}{l.done ? ' (read)' : ''}</Text>
                <Text variant="caption" tone="muted">{l.why}</Text>
              </div>
            ))}
          </ListGroup>
        </Section>
      )}
      {sources.length > 0 && (
        <Section title="Sources">
          <ListGroup>
            {sources.map((s) => (
              <div key={s.id} className="flex flex-col gap-0.5">
                <Text variant="small">{s.title}</Text>
                {s.note && <Text variant="caption" tone="muted">{s.note}</Text>}
              </div>
            ))}
          </ListGroup>
        </Section>
      )}
    </div>
  );
}
