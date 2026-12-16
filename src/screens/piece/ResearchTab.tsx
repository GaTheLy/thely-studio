import { Link } from 'react-router';
import { fmtDay } from '../../domain/dates';
import type { Db, Piece } from '../../domain/types';
import { useBase } from '../../hooks/useBase';
import { EmptyState, ListGroup, Section, Text } from '../../ui';
import { BriefLists } from '../ideas/BriefLists';

/** What the piece came from: notes, finds, and interactive checklists for prep ("Before you make it") and sources. */
export function ResearchTab({ db, piece }: { db: Db; piece: Piece }) {
  const finds = piece.findIds.flatMap((f) => db.finds[f] ?? []);
  const idea = piece.ideaId ? db.ideas[piece.ideaId] : undefined;
  const notes = idea?.notes.trim() ?? '';
  const base = useBase();
  if (!idea && !notes && !finds.length) {
    return <EmptyState>No research is attached to this piece. Your notes on its idea, its finds, sources and prep show up here.</EmptyState>;
  }
  return (
    <div className="flex w-full flex-col gap-8">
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
      {idea && <BriefLists idea={idea} checklists />}
    </div>
  );
}
