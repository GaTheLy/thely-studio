import { useState, type ComponentProps } from 'react';
import { useNavigate } from 'react-router';
import type { Db, ID } from '../../domain/types';
import { useRemovePieces, useToday } from '../../hooks/useDb';
import { useCreateIdea, useMakeIt, useRemoveIdea } from '../../hooks/useIdeas';
import { useToast } from '../../shell/Toasts';
import { Button, Field, Input, Select, Sheet, Text, Textarea, Toggle } from '../../ui';
import { MakeItForm } from './MakeItForm';
import { madeText, makeLabel, toPieces } from './MakeItSheet';
import { useMakeItDraft, type MakeItPick } from './useMakeItDraft';

export interface NewIdeaInitial { title?: string; pillarId?: ID; fromFindId?: ID; findIds?: ID[] }
const NO_FINDS: ID[] = [];

/**
 * The user's own idea, from anywhere (Ideas, the board, a find, a result). "Make it now" makes
 * it into pieces in the same step, for creators who already know; it is the same path, compressed.
 */
export function NewIdeaSheet({ db, open, onClose, initial, placement, base = '' }: {
  db: Db;
  open: boolean;
  onClose: () => void;
  initial?: NewIdeaInitial;
  placement?: ComponentProps<typeof Sheet>['placement'];
  /** Where the idea pages live: '' on the Mac, '/m' on the phone. */
  base?: string;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="New idea" placement={placement}>
      {/* Remounts on each open, so the fields start from `initial` again. */}
      {open && <NewIdeaBody db={db} initial={initial} base={base} onDone={onClose} />}
    </Sheet>
  );
}

function NewIdeaBody({ db, initial, base, onDone }: { db: Db; initial?: NewIdeaInitial; base: string; onDone: () => void }) {
  const today = useToday();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [pillarId, setPillarId] = useState(initial?.pillarId ?? '');
  const [notes, setNotes] = useState('');
  const [now, setNow] = useState(false);
  const [picks, setPicks] = useState<MakeItPick[]>([]);
  const rows = useMakeItDraft(db, { title, findIds: initial?.findIds ?? NO_FINDS }, picks, today);
  const create = useCreateIdea();
  const make = useMakeIt();
  const removeIdea = useRemoveIdea();
  const removePieces = useRemovePieces();
  const toast = useToast();
  const navigate = useNavigate();
  const fail = (err: Error) => toast({ text: err.message });
  const ready = title.trim() !== '' && (!now || (rows.length > 0 && rows.every((r) => r.platforms.length > 0)));
  // One submit at a time: there's a gap between the two saves where neither is pending.
  const [saving, setSaving] = useState(false);
  const busy = saving || create.isPending || make.isPending;

  const submit = async () => {
    const name = title.trim();
    const id = await create.mutateAsync({ title: name, pillarId: pillarId || undefined, notes: notes.trim() || undefined, fromFindId: initial?.fromFindId, findIds: initial?.findIds });
    // The sheet is closed by the time Undo is pressed, so errors come back through the promise.
    const undoIdea = () => void removeIdea.mutateAsync(id).catch(fail);
    if (!now) {
      onDone();
      navigate(`${base}/ideas/${id}`);
      // Undo takes the idea away, so leave its page for the list.
      toast({ text: `Added "${name}" to your ideas.`, undo: () => { navigate(`${base}/ideas`); undoIdea(); } });
      return;
    }
    const ids = await make.mutateAsync({ ideaId: id, pieces: toPieces(rows) }).catch((err: Error) => {
      // The idea is kept; making it can be tried again from its page.
      onDone();
      navigate(`${base}/ideas/${id}`);
      fail(err);
      return null;
    });
    if (!ids) return;
    onDone();
    toast({ text: madeText(name, rows), undo: () => void removePieces.mutateAsync(ids).then(() => removeIdea.mutateAsync(id)).catch(fail) });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready || busy) return;
        setSaving(true);
        submit().catch(fail).finally(() => setSaving(false));
      }}
    >
      <Field label="Working title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What's the idea?" required /></Field>
      <Field label="Pillar">
        <Select value={pillarId} onChange={(e) => setPillarId(e.target.value)}>
          <option value="">No pillar</option>
          {db.settings.strategy.pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </Field>
      <Field label="Notes" hint="Only you write here."><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Angles, what you want to say, who it's for" /></Field>
      <Toggle label="Make it now" checked={now} onChange={() => setNow(!now)} />
      {now ? (
        <>
          <MakeItForm db={db} made={[]} value={picks} rows={rows} today={today} onChange={setPicks} />
          {picks.length === 0 && <Text variant="small" tone="muted">Tick a format to make it now.</Text>}
        </>
      ) : (
        <Text variant="small" tone="muted">It goes into your ideas. Open it to research it with the agent, then make it when it's ready.</Text>
      )}
      <div><Button type="submit" variant="primary" disabled={!ready || busy}>{now ? `Add and ${makeLabel(rows).toLowerCase()}` : 'Add idea'}</Button></div>
    </form>
  );
}
