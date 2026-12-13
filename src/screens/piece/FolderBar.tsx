import { FolderOpen, Link2 } from 'lucide-react';
import { folderSummary, matchFiles } from '../../domain/footage';
import type { Db, Piece } from '../../domain/types';
import { useMatchFiles, useUpdatePiece } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, EditableText, ListGroup, Text } from '../../ui';

/**
 * The piece's footage folder: where it is, how many files are in it and how many aren't
 * linked to a shot yet. CDE links to files there; it never copies them.
 */
export function FolderBar({ db, piece }: { db: Db; piece: Piece }) {
  const update = useUpdatePiece();
  const match = useMatchFiles();
  const toast = useToast();
  const photo = piece.format === 'photo';
  const { all, open } = folderSummary(db, piece);
  const matchable = matchFiles(db, piece).length;
  return (
    <ListGroup>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FolderOpen size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" aria-hidden />
        <div className="flex min-w-48 flex-1 flex-col gap-0.5">
          <EditableText label={photo ? 'Photos folder' : 'Footage folder'} size="small" value={piece.footageFolder ?? ''} placeholder={`${db.settings.footageFolder}/${piece.title}`} onCommit={(footageFolder) => update.mutate({ id: piece.id, patch: { footageFolder } })} />
          <Text variant="caption" tone="muted">
            {piece.footageFolder ? `${all} ${all === 1 ? 'file' : 'files'}${open ? ` · ${open} not linked yet` : all ? ' · all linked' : ''}. CDE links to these files; it never copies them.` : 'Set the folder your camera or phone files go into. CDE links to them there and never copies them.'}
          </Text>
        </div>
        {matchable > 0 && (
          <Button size="sm" icon={Link2} disabled={match.isPending} onClick={() => match.mutate(piece.id, { onSuccess: (n) => toast({ text: `Linked ${n} ${n === 1 ? 'file' : 'files'}${photo ? ', in the order they were taken' : ' by name'}.` }) })}>
            {photo ? `Fill in order (${matchable})` : `Match by name (${matchable})`}
          </Button>
        )}
      </div>
    </ListGroup>
  );
}
