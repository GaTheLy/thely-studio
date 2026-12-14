import { Plus, Trash2 } from 'lucide-react';
import { unlinkedFiles } from '../../domain/footage';
import type { Db, ID, Piece } from '../../domain/types';
import { useDeleteShot, useReorderShots, useUpsertShot } from '../../hooks/useDb';
import { Button, Checkbox, DragHandle, EditableText, EmptyState, isCdeDrag, readDrag, Section, Table, Td, Text, Th, Tr } from '../../ui';
import { ClipCell } from './ClipCell';
import { FolderBar } from './FolderBar';
import { ListField, PostField } from './publish/PostField';

/**
 * A photo post is photos and a caption. The list is the photos to take (handy for a
 * before-and-after), the photo picked for each from the folder, and which go in the post,
 * in order. The caption is the post's own, the same one the Publish kit shows.
 */
export function PhotosTab({ db, piece }: { db: Db; piece: Piece }) {
  const upsert = useUpsertShot();
  const remove = useDeleteShot();
  const reorder = useReorderShots();
  const frames = Object.values(db.shots).filter((s) => s.pieceId === piece.id).sort((a, b) => a.order - b.order);
  const ids = frames.map((f) => f.id);
  const unlinked = unlinkedFiles(db, piece);
  const inPost = frames.filter((f) => f.done && f.takes.length);
  const post = Object.values(db.outputs).find((o) => o.pieceId === piece.id && o.kind === 'main');
  const moveTo = (id: ID, to: number) => {
    const rest = ids.filter((x) => x !== id);
    rest.splice(Math.max(0, Math.min(to, rest.length)), 0, id);
    reorder.mutate({ pieceId: piece.id, ids: rest });
  };
  const add = () => upsert.mutate({ pieceId: piece.id, group: 'Photos', framing: 'wide' });

  return (
    <div className="flex flex-col gap-8">
      <Section title="Photos">
        {frames.length > 0 && <Text variant="small" tone="muted">{inPost.length} of {frames.length} in the post{post?.platform === 'instagram' ? ', in this order. Instagram takes up to 20.' : ', in this order.'}</Text>}
        <FolderBar db={db} piece={piece} />
        {frames.length === 0 ? <EmptyState action={<Button icon={Plus} onClick={add}>Add a photo</Button>}>No photos planned yet. Add the ones you want to take, then pick each from the folder.</EmptyState> : (
          <Table label="Photos" cols={['w-10', 'w-10', '', 'w-48', 'w-28', 'w-12']} head={<><Th><span className="sr-only">Order</span></Th><Th>#</Th><Th>What to take</Th><Th>Photo</Th><Th>In the post</Th><Th><span className="sr-only">Delete</span></Th></>}>
            {frames.map((f, i) => {
              const n = String(i + 1).padStart(2, '0');
              return (
                <Tr key={f.id} onDragOver={(e) => isCdeDrag(e) && e.preventDefault()} onDrop={(e) => { const item = readDrag(e); if (item?.kind === 'row' && item.id !== f.id) moveTo(item.id, i); }}>
                  <Td><DragHandle id={f.id} label={`photo ${n}`} onMove={(d) => moveTo(f.id, i + d)} /></Td>
                  <Td mono><span className="block pt-1.5">{n}</span></Td>
                  <Td><EditableText label={`What to take, photo ${n}`} size="small" value={f.description} placeholder="Before: wide from the door" onCommit={(description) => upsert.mutate({ id: f.id, pieceId: piece.id, description })} /></Td>
                  <Td><ClipCell shot={f} n={`photo ${n}`} unlinked={unlinked} photo /></Td>
                  <Td><span className="block pt-1.5"><Checkbox label={<Text as="span" variant="small">{f.done ? 'Yes' : 'No'}</Text>} checked={f.done} disabled={!f.takes.length} onChange={() => upsert.mutate({ id: f.id, pieceId: piece.id, done: !f.done })} /></span></Td>
                  <Td><Button size="sm" variant="ghost" icon={Trash2} aria-label={`Delete photo ${n}`} onClick={() => remove.mutate(f.id)} /></Td>
                </Tr>
              );
            })}
          </Table>
        )}
        {frames.length > 0 && <div><Button size="sm" icon={Plus} onClick={add}>Add a photo</Button></div>}
      </Section>

      {post && (
        <Section title="Caption">
          <Text variant="small" tone="muted">The same caption the Publish kit shows, ready to copy at posting time.</Text>
          <PostField output={post} field="caption" label="Caption" limit={2200} multiline />
          <ListField output={post} field="hashtags" label="Hashtags" />
        </Section>
      )}
    </div>
  );
}
