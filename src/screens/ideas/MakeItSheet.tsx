import { useState } from 'react';
import { fmtDay } from '../../domain/dates';
import { aFormat } from '../../domain/format';
import { defaultPlatforms, isMade, piecesOf } from '../../domain/ideas';
import type { Db, Idea } from '../../domain/types';
import { useRemovePieces, useToday } from '../../hooks/useDb';
import { useMakeIt } from '../../hooks/useIdeas';
import { useToast } from '../../shell/Toasts';
import { Button, Sheet, Text } from '../../ui';
import { MakeItForm } from './MakeItForm';
import { useMakeItDraft, type MakeItPick, type MakeItRow } from './useMakeItDraft';

/** The pieces Make it would make, as the API takes them. */
export const toPieces = (rows: MakeItRow[]) => rows.map((r) => ({ format: r.format, platforms: r.platforms, publishDate: r.placement.publishDate }));

/** "Make it", "Make 2 pieces", or "Make it anyway" when a week runs over. */
export const makeLabel = (rows: MakeItRow[]) =>
  rows.some((r) => !r.check.ok) ? 'Make it anyway' : rows.length > 1 ? `Make ${rows.length} pieces` : 'Make it';

/** What the toast says after Make it. */
export function madeText(title: string, rows: MakeItRow[]) {
  const [one] = rows;
  return rows.length === 1 && one ? `Made "${title}" as ${aFormat(one.format)} for ${fmtDay(one.placement.publishDate)}.` : `Made ${rows.length} pieces from "${title}".`;
}

/** The only way onto the board: one idea, made into one or more pieces, each with its date. */
export function MakeItSheet({ db, idea, open, onClose }: { db: Db; idea: Idea; open: boolean; onClose: () => void }) {
  const [submitState, setSubmitState] = useState<{ ready: boolean; label: string; pending: boolean }>({
    ready: false,
    label: 'Make it',
    pending: false,
  });

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Make "${idea.title}"`}
      footer={
        <Button type="submit" form="make-it-form" variant="primary" loading={submitState.pending} disabled={!submitState.ready || submitState.pending}>
          {submitState.pending ? 'Making…' : submitState.label}
        </Button>
      }
    >
      {/* Remounts on each open, so the form starts from the idea's suggestion again. */}
      {open && <MakeItBody db={db} idea={idea} onDone={onClose} onSubmitState={setSubmitState} />}
    </Sheet>
  );
}

function MakeItBody({
  db,
  idea,
  onDone,
  onSubmitState,
}: {
  db: Db;
  idea: Idea;
  onDone: () => void;
  onSubmitState: (next: { ready: boolean; label: string; pending: boolean }) => void;
}) {
  const today = useToday();
  const made = piecesOf(db, idea);
  const first = !isMade(db, idea) && idea.suggestedFormat;
  const [picks, setPicks] = useState<MakeItPick[]>(first ? [{ format: first, platforms: defaultPlatforms(db, first) }] : []);
  const rows = useMakeItDraft(db, idea, picks, today);
  const make = useMakeIt();
  const remove = useRemovePieces();
  const toast = useToast();
  const ready = rows.length > 0 && rows.every((r) => r.platforms.length > 0);
  const label = makeLabel(rows);
  const [prevSig, setPrevSig] = useState('');
  const sig = `${ready}|${label}|${make.isPending}`;
  if (sig !== prevSig) {
    setPrevSig(sig);
    queueMicrotask(() => onSubmitState({ ready, label, pending: make.isPending }));
  }

  return (
    <form
      id="make-it-form"
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready || make.isPending) return;
        make.mutateAsync({ ideaId: idea.id, pieces: toPieces(rows) }).then(
          (ids) => {
            onDone();
            toast({ text: madeText(idea.title, rows), undo: () => void remove.mutateAsync(ids).catch(() => undefined) });
          },
          () => undefined,
        );
      }}
    >
      <MakeItForm db={db} made={made} value={picks} rows={rows} today={today} onChange={setPicks} />
      <Text variant="small" tone="muted">Each piece goes into Queued with an empty script, its posts dated, and its shoot and edit days on the calendar.</Text>
    </form>
  );
}
