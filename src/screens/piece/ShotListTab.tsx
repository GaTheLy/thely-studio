import { Clapperboard, MoreHorizontal, Plus, Printer, Smartphone, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { changedToday } from '../../domain/changes';
import { fmtDay } from '../../domain/dates';
import { shotsFromNotes } from '../../domain/script';
import { unlinkedFiles } from '../../domain/footage';
import { FolderBar } from './FolderBar';
import type { Db, ID, Piece, Shot, Task } from '../../domain/types';
import { useMakeShotList, useMoveBlock, useReorderShots, useToday, useUpdatePiece, useUpsertShot } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, DateField, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, EditableText, EmptyState, LinkButton, ListGroup, ReviewBar, Table, Td, Text, Th, Tr } from '../../ui';
import { SHOT_COLS, ShotRow } from './ShotRow';

const list = (n: number[]) => (n.length < 2 ? `${n[0] ?? ''}` : `${n.slice(0, -1).join(', ')} and ${n.at(-1) ?? ''}`);

/** The shot list: shoot details, then shots in groups. Every cell is editable; the agent only suggests. */
export function ShotListTab({ db, piece }: { db: Db; piece: Piece }) {
  const today = useToday();
  const upsert = useUpsertShot();
  const reorder = useReorderShots();
  const update = useUpdatePiece();
  const moveBlock = useMoveBlock();
  const makeShots = useMakeShotList();
  const toast = useToast();
  const [error, setError] = useState<string>();

  const shots = Object.values(db.shots).filter((s) => s.pieceId === piece.id).sort((a, b) => a.order - b.order);
  const ids = shots.map((s) => s.id);
  const groups = [...new Set(shots.map((s) => s.group ?? 'Shots'))];
  const shoot = Object.values(db.blocks).find((b) => b.pieceId === piece.id && b.kind === 'shoot');
  const places = [...new Set(shots.map((s) => s.location).filter(Boolean))];
  const suggested = shots.filter((s) => s.suggestion);
  const tasks = new Map<ID, Task>(Object.values(db.tasks).flatMap((t) => (t.pieceId === piece.id && t.source?.kind === 'script-line' ? [[t.source.blockId, t]] : [])));
  const marks = changedToday(db, today);
  const fromNotes = shotsFromNotes(db.scripts[piece.id]?.blocks ?? [], shots).length;
  const unlinked = unlinkedFiles(db, piece);

  const moveTo = (id: ID, to: number) => {
    const rest = ids.filter((x) => x !== id);
    rest.splice(Math.max(0, Math.min(to, rest.length)), 0, id);
    // A shot moved into another group's place joins that group.
    const target = shots[Math.min(to, shots.length - 1)];
    const moved = shots.find((s) => s.id === id);
    if (moved && target && moved.group !== target.group) upsert.mutate({ id, pieceId: piece.id, group: target.group });
    reorder.mutate({ pieceId: piece.id, ids: rest });
  };
  const add = (group: string) => upsert.mutate({ pieceId: piece.id, group });
  const rename = (from: string, to: string) => shots.filter((s) => (s.group ?? 'Shots') === from).forEach((s) => upsert.mutate({ id: s.id, pieceId: piece.id, group: to }));
  const removeList = () => {
    update.mutate({ id: piece.id, patch: { hasShotList: false } });
    toast({ text: 'Shot list removed. Its shots are kept, so you can bring it back.', undo: () => update.mutate({ id: piece.id, patch: { hasShotList: true } }) });
  };
  const onError = (e: Error) => setError(e.message);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Text as="span" variant="caption" tone="muted" mono>{shots.length} {shots.length === 1 ? 'shot' : 'shots'} · {shots.filter((s) => s.done).length} filmed</Text>
        <span className="flex-1" />
        {fromNotes > 0 && <Button size="sm" icon={Clapperboard} disabled={makeShots.isPending} onClick={() => makeShots.mutate(piece.id, { onError })}>Make shots from notes</Button>}
        <LinkButton size="sm" variant="ghost" icon={Smartphone} to={`/m/shoot/${piece.id}`}>Open on your phone</LinkButton>
        <Button size="sm" variant="ghost" icon={Printer} onClick={() => window.print()}>Print</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="ghost" icon={MoreHorizontal} aria-label="More shot list actions" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem icon={Trash2} destructive onSelect={removeList}>
              Delete shot list
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {error && <Text variant="small" tone="secondary">{error}</Text>}

      <ListGroup>
        <div className="flex flex-wrap gap-4">
          <div className="flex min-w-32 flex-1 flex-col gap-1">
            <Text variant="caption" tone="muted">Day</Text>
            {shoot ? (
              <DateField label="Shoot day" value={shoot.date} onCommit={(date) => moveBlock.mutate({ id: shoot.id, date })} />
            ) : <Text variant="small" tone="muted">No shoot day yet</Text>}
            {shoot && <Text variant="caption" tone="muted" mono>{fmtDay(shoot.date)}{shoot.time ? `, ${shoot.time}` : ''}</Text>}
          </div>
          <div className="flex min-w-32 flex-1 flex-col gap-1">
            <Text variant="caption" tone="muted">Location</Text>
            <Text variant="small">{places.join(', ') || 'Set where on each shot'}</Text>
          </div>
          <div className="flex min-w-32 flex-1 flex-col gap-1">
            <Text variant="caption" tone="muted">Kit</Text>
            <EditableText label="Kit" size="small" value={piece.shootKit ?? ''} placeholder="Camera, mic, lights" onCommit={(shootKit) => update.mutate({ id: piece.id, patch: { shootKit } })} />
          </div>
          <div className="flex min-w-32 flex-1 flex-col gap-1">
            <Text variant="caption" tone="muted">Order</Text>
            <Text variant="small">{groups.join(', then ') || 'Add shots first'}</Text>
          </div>
        </div>
      </ListGroup>

      <FolderBar db={db} piece={piece} />

      {suggested.length > 0 && (
        <ReviewBar actions={<Button size="sm" onClick={() => document.getElementById(`suggestion-${suggested[0]?.id ?? ''}`)?.focus()}>Review {suggested.length}</Button>}>
          The script rewrite touches {suggested.length === 1 ? 'shot' : 'shots'} {list(suggested.map((s) => shots.indexOf(s) + 1))}. Shots you edited are never changed.
        </ReviewBar>
      )}

      {shots.length === 0 ? (
        <EmptyState action={<Button icon={Plus} onClick={() => add('Camera')}>Add a shot</Button>}>No shots yet. Add one, or make them from the filming notes in the script.</EmptyState>
      ) : (
        <Table label="Shot list" head={<><Th><span className="sr-only">Order</span></Th><Th>#</Th><Th>Framing</Th><Th>Line, shot and where</Th><Th>Clip</Th><Th>Done</Th></>}>
          {groups.flatMap((g) => [
            <Tr key={`group-${g}`}>
              <Td />
              <Td colSpan={SHOT_COLS - 2}><EditableText label={`Group name ${g}`} size="small" value={g} onCommit={(t) => t.trim() && rename(g, t.trim())} /></Td>
              <Td><Button size="sm" variant="ghost" icon={Plus} aria-label={`Add a shot to ${g}`} onClick={() => add(g)} /></Td>
            </Tr>,
            ...shots.filter((s: Shot) => (s.group ?? 'Shots') === g).map((s) => {
              const i = shots.indexOf(s);
              const task = s.scriptBlockId ? tasks.get(s.scriptBlockId) : undefined;
              return <ShotRow key={s.id} shot={s} n={i + 1} task={task} taskChanged={!!task && marks.has(task.id)} unlinked={unlinked} onMove={(d) => moveTo(s.id, i + d)} onDrop={(id) => moveTo(id, i)} />;
            }),
          ])}
        </Table>
      )}
      {shots.length > 0 && (
        <div className="flex gap-2">
          <Button size="sm" icon={Plus} onClick={() => add(groups.at(-1) ?? 'Camera')}>Add shot</Button>
          <Button size="sm" icon={Plus} onClick={() => add(`Group ${groups.length + 1}`)}>Add group</Button>
        </div>
      )}
    </div>
  );
}
