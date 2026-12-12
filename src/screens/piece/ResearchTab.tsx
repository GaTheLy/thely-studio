import { Link } from 'react-router';
import { fmtDay } from '../../domain/dates';
import type { Db, Piece } from '../../domain/types';
import { EmptyState, ListGroup, Section, Text } from '../../ui';

/** What the piece came from: its finds and briefs, and its idea's sources. Only what CDE saved. */
export function ResearchTab({ db, piece }: { db: Db; piece: Piece }) {
  const finds = piece.findIds.flatMap((f) => db.finds[f] ?? []);
  const idea = piece.ideaId ? db.ideas[piece.ideaId] : undefined;
  const sources = idea?.brief.sources ?? [];
  if (!finds.length && !sources.length) return <EmptyState>No research is attached to this piece. Finds and briefs from a plan show up here.</EmptyState>;
  return (
    <div className="flex max-w-doc flex-col gap-8">
      {idea && <Text variant="small" tone="muted">From the idea <Link to={`/ideas/${idea.id}`} className="rounded-tag text-ink hover:underline">{idea.title}</Link>.</Text>}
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
