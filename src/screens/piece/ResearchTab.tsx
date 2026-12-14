import { Link } from 'react-router';
import { fmtDay } from '../../domain/dates';
import type { Db, Piece } from '../../domain/types';
import { useBase } from '../../hooks/useBase';
import { EmptyState, ListGroup, OutLink, Section, Text } from '../../ui';

/** What the piece came from: your notes on its idea, its finds and briefs, what was to do before making it, and the idea's sources. Only what CDE saved. */
export function ResearchTab({ db, piece }: { db: Db; piece: Piece }) {
  const finds = piece.findIds.flatMap((f) => db.finds[f] ?? []);
  const idea = piece.ideaId ? db.ideas[piece.ideaId] : undefined;
  const sources = idea?.brief.sources ?? [];
  const prep = idea?.brief.prep ?? [];
  const notes = idea?.notes.trim() ?? '';
  const base = useBase();
  if (!notes && !finds.length && !sources.length && !prep.length) return <EmptyState>No research is attached to this piece. Your notes on its idea, its finds, sources and prep show up here.</EmptyState>;
  return (
    <div className="flex max-w-doc flex-col gap-8">
      {idea && notes && (
        <Section title="Your notes">
          {/* Notes keep their line breaks. */}
          <div className="whitespace-pre-line"><Text variant="reading" tone="secondary">{notes}</Text></div>
          <Text variant="small" tone="muted"><Link to={`${base}/ideas/${idea.id}`} className="rounded-tag text-ink hover:underline">Edit on the idea</Link></Text>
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
      {prep.length > 0 && (
        <Section title="Before you make it">
          <ListGroup>
            {prep.map((p) => (
              <div key={p.id} className="flex flex-col gap-0.5">
                <Text variant="small" tone={p.done ? 'muted' : 'default'}>{p.text}{p.done ? ' (done)' : ''}</Text>
                {p.url && <OutLink url={p.url} />}
                {p.note && <Text variant="caption" tone="muted">{p.note}</Text>}
              </div>
            ))}
          </ListGroup>
          <Text variant="small" tone="muted"><Link to={`${base}/ideas/${piece.ideaId}`} className="rounded-tag text-ink hover:underline">Edit on the idea</Link></Text>
        </Section>
      )}
      {sources.length > 0 && (
        <Section title="Sources">
          <ListGroup>
            {sources.map((s) => (
              <div key={s.id} className="flex flex-col gap-0.5">
                <Text variant="small">{s.title}</Text>
                {s.note && <Text variant="caption" tone="muted">{s.note}</Text>}
                {s.url && <OutLink url={s.url} />}
              </div>
            ))}
          </ListGroup>
        </Section>
      )}
    </div>
  );
}

