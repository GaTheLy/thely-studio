import { fmtDay } from '../../domain/dates';
import { BRIEF_LABELS, briefFields } from '../../domain/ideas';
import type { Db, Piece } from '../../domain/types';
import { EmptyState, ListGroup, Section, Text } from '../../ui';

/** What the piece came from: its finds and briefs, and its idea's sources. Only what CDE saved. */
export function ResearchTab({ db, piece }: { db: Db; piece: Piece }) {
  const finds = piece.findIds.flatMap((f) => db.finds[f] ?? []);
  const idea = piece.ideaId ? db.ideas[piece.ideaId] : undefined;
  const sources = idea?.brief.sources ?? [];
  const fmt = idea?.formats.find((f) => f.id === piece.ideaFormatId);
  const started = fmt ? briefFields(fmt.format).filter((k) => fmt.brief.fields[k]?.text.trim()) : [];
  if (!finds.length && !sources.length && !started.length) return <EmptyState>No research is attached to this piece. Finds, sources and the brief it started from show up here.</EmptyState>;
  return (
    <div className="flex max-w-doc flex-col gap-8">
      {fmt && started.length > 0 && (
        <Section title="The brief it started from">
          <Text variant="small" tone="muted">Kept on the idea as the record{fmt.startedAt ? ` from ${fmtDay(fmt.startedAt.slice(0, 10))}` : ''}. The script and captions began from it; changes there don't change this.</Text>
          <ListGroup>
            {started.map((k) => (
              <div key={k} className="flex flex-col gap-0.5">
                <Text variant="caption" tone="muted">{BRIEF_LABELS[k]}</Text>
                <Text variant="small">{fmt.brief.fields[k]?.text}</Text>
              </div>
            ))}
          </ListGroup>
        </Section>
      )}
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
