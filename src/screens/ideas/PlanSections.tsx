import { addDays, datePart, fmtDay, weekStartOf } from '../../domain/dates';
import { firstToBoard, prepTasks } from '../../domain/ideas';
import type { Db, Plan } from '../../domain/types';
import { useToggleTask } from '../../hooks/useDb';
import { Checkbox, EmptyState, ListGroup, Section, Text } from '../../ui';

/** Reading and Needs, due before each post. A preview while it's a draft; real tasks after approval. */
export function PlanPrep({ db, plan }: { db: Db; plan: Plan }) {
  const toggle = useToggleTask();
  const pieceIds = new Set(Object.values(db.pieces).filter((p) => p.planId === plan.id).map((p) => p.id));
  const items =
    plan.status === 'approved'
      ? Object.values(db.tasks).filter((t) => pieceIds.has(t.pieceId) && t.due).map((t) => ({ id: t.id, title: t.title, due: t.due ?? '', done: t.done, real: true }))
      : plan.slots
          // Reading and needs belong to the idea: they come once, with its first slot, and not at all if it's already a piece.
          .filter((s, i, all) => {
            const idea = s.ideaId ? db.ideas[s.ideaId] : undefined;
            return !!idea && all.findIndex((x) => x.ideaId === s.ideaId) === i && firstToBoard(idea);
          })
          .flatMap((s) => {
            const idea = s.ideaId ? db.ideas[s.ideaId] : undefined;
            return (idea ? prepTasks(idea, s.publishDate) : []).map((t, i) => ({ id: `${s.id}-${i}`, ...t, done: false, real: false }));
          });
  const weeks = [...new Set(items.map((t) => weekStartOf(datePart(t.due))))].sort();
  return (
    <Section title="Prep checklist">
      <Text variant="small" tone="muted">
        {plan.status === 'approved' ? 'Reading and things to get ready, due a few days before each post. They are on your calendar too.' : 'Reading and things to get ready, due a few days before each post. These become tasks on your calendar when you approve.'}
      </Text>
      {items.length === 0 ? (
        <EmptyState>Nothing to prepare yet. Ideas with a reading list or Needs add their prep here.</EmptyState>
      ) : (
        weeks.map((w) => (
          <div key={w} className="flex flex-col gap-2">
            <Text variant="caption" tone="muted">Week of {fmtDay(w, true)} to {fmtDay(addDays(w, 6))}</Text>
            <ListGroup>
              {items.filter((t) => weekStartOf(datePart(t.due)) === w).sort((a, b) => a.due.localeCompare(b.due)).map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-3">
                  {t.real ? <Checkbox label={<Text as="span" variant="small">{t.title}</Text>} checked={t.done} onChange={() => toggle.mutate(t.id)} /> : <Text as="span" variant="small">{t.title}</Text>}
                  <Text as="span" variant="caption" tone="muted" mono>{fmtDay(datePart(t.due))}</Text>
                </div>
              ))}
            </ListGroup>
          </div>
        ))
      )}
    </Section>
  );
}
