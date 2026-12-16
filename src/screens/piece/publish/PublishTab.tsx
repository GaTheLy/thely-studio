import { BellRing, Plus } from 'lucide-react';
import { useState } from 'react';
import { changedToday } from '../../../domain/changes';
import { datePart, fmtDay, timePart } from '../../../domain/dates';
import { linkOrderProblems, linkProblemSummary } from '../../../domain/links';
import type { Db, Output, Piece } from '../../../domain/types';
import { useAddTask, useFixLinkOrder, useSetReminders, useToday, useToggleTask } from '../../../hooks/useDb';
import { Banner, Button, Checkbox, EmptyState, Input, ListGroup, ReviewBar, Section, Text } from '../../../ui';
import { OutputCard } from './OutputCard';

const ORDER: Output['kind'][] = ['main', 'vertical-cut', 'crosspost', 'teaser', 'text-post'];

/** Everything to post: one card per post, the teaser rule, after-posting tasks and "Set N reminders". */
export function PublishTab({ db, piece }: { db: Db; piece: Piece }) {
  const today = useToday();
  const remind = useSetReminders();
  const fix = useFixLinkOrder();
  const toggle = useToggleTask();
  const addTask = useAddTask();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();
  const outputs = Object.values(db.outputs)
    .filter((o) => o.pieceId === piece.id)
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''));
  const problems = linkOrderProblems(Object.values(db.outputs), Object.values(db.tasks)).filter((p) => outputs.some((o) => o.id === p.outputId));
  const toRemind = outputs.filter((o) => o.scheduledAt && (o.status === 'draft' || o.status === 'ready'));
  // After-posting tasks: the ones tied to posts, plus the user's own; not the prep or the slips.
  const tasks = Object.values(db.tasks)
    .filter((t) => t.pieceId === piece.id && !t.blocks && (t.outputId || t.source?.kind === 'script-line' || t.source?.kind === 'user'))
    .sort((a, b) => (a.due ?? 'z').localeCompare(b.due ?? 'z'));
  const marks = changedToday(db, today);
  const onError = (e: Error) => setError(e.message);

  return (
    <div className="flex w-full flex-col gap-8">
      <Banner icon={BellRing}>TheLy doesn't post for you. At each time your phone gets a reminder with the video and caption ready to copy.</Banner>

      {problems.map((p) => {
        const from = db.outputs[p.outputId];
        const to = db.outputs[p.targetId];
        if (!from || !to) return null;
        return (
          <ReviewBar key={p.outputId} actions={<Button size="sm" variant="primary" disabled={fix.isPending} onClick={() => fix.mutate(p.outputId, { onError })}>Fix the order</Button>}>
            {linkProblemSummary(p, from, to)} Until then it should say "{p.reword}", with a task to add the link at {timePart(p.targetAt)} that day.
          </ReviewBar>
        );
      })}
      {error && <Text variant="small" tone="secondary">{error}</Text>}

      {outputs.length === 0 ? <EmptyState>This piece has no posts yet.</EmptyState> : (
        <div className={`grid grid-cols-1 gap-4 ${outputs.length > 1 ? '@4xl:grid-cols-2' : ''}`}>
          {outputs.map((o) => <OutputCard key={o.id} db={db} piece={piece} output={o} changed={marks.has(o.id)} />)}
        </div>
      )}

      <Section title="After posting">
        {tasks.length === 0 ? (
          <Text variant="small" tone="muted">Setting reminders adds the usual ones: reply to comments for the first hour, and type in the 48-hour numbers.</Text>
        ) : (
          <ListGroup>
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3">
                <Checkbox label={<Text as="span" variant="small" tone={t.done ? 'muted' : 'default'}>{t.title}</Text>} checked={t.done} onChange={() => toggle.mutate(t.id)} />
                <Text as="span" variant="caption" tone="muted" mono>{t.due ? `${fmtDay(datePart(t.due))}, ${timePart(t.due)}` : 'No time'}</Text>
              </div>
            ))}
          </ListGroup>
        )}
        <div className="flex items-center gap-2">
          <div className="flex-1"><Input aria-label="New after-posting task" placeholder="Add a task, for example: share it in the newsletter" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => {
            if (e.key === 'Enter' && draft.trim()) {
              addTask.mutate({ pieceId: piece.id, title: draft.trim() }, { onSuccess: () => setDraft('') });
            }
          }} /></div>
          <Button size="sm" icon={Plus} disabled={!draft.trim()} onClick={() => {
            addTask.mutate({ pieceId: piece.id, title: draft.trim() }, { onSuccess: () => setDraft('') });
          }}>Add</Button>
        </div>
      </Section>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon={BellRing} loading={remind.isPending} disabled={toRemind.length === 0 || remind.isPending} onClick={() => remind.mutate(piece.id, { onError })}>
          {toRemind.length === 0 ? (outputs.some((o) => o.status === 'reminder-set') ? 'Reminders are set' : 'Set reminders') : `Set ${toRemind.length} ${toRemind.length === 1 ? 'reminder' : 'reminders'}`}
        </Button>
        <Text as="span" variant="caption" tone="muted">{toRemind.length > 0 ? 'Each post goes on your phone\'s Today list at its time, and the piece moves to Scheduled.' : 'Press "I posted it" on each post once it is out.'}</Text>
      </div>
    </div>
  );
}
