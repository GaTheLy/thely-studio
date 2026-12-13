import { FolderOpen, Link2 } from 'lucide-react';
import { folderSummary, matchFiles } from '../../domain/footage';
import type { Db, Piece } from '../../domain/types';
import { useChooseFolder, useMatchFiles, useUpdatePiece } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, ListGroup, Text } from '../../ui';

/** "~/Movies/CDE/Morning routine" → "Morning routine": the folder's own name, which is what people recognise. */
const folderName = (path: string) => path.split('/').filter(Boolean).pop() ?? path;

/**
 * The piece's footage folder: which one, how many files it has and how many aren't linked to
 * a shot yet. "Choose folder…" opens the folder picker; CDE links to the files there and never
 * copies them.
 */
export function FolderBar({ db, piece }: { db: Db; piece: Piece }) {
  const update = useUpdatePiece();
  const choose = useChooseFolder();
  const match = useMatchFiles();
  const toast = useToast();
  const photo = piece.format === 'photo';
  const { all, open } = folderSummary(db, piece);
  const matchable = matchFiles(db, piece).length;
  const word = photo ? 'photos' : 'footage';

  const pick = () =>
    choose.mutate(photo ? 'photo' : 'video', {
      onSuccess: (folder) => {
        if (!folder) return;
        update.mutate({ id: piece.id, patch: { footageFolder: folder.name, footage: folder.files } });
        toast({ text: `${folder.name}: ${folder.files.length} ${folder.files.length === 1 ? 'file' : 'files'} found. Nothing was copied.` });
      },
      onError: (e) => toast({ text: e.message }),
    });

  return (
    <ListGroup>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FolderOpen size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" aria-hidden />
        <div className="flex min-w-48 flex-1 flex-col gap-0.5">
          {piece.footageFolder ? (
            <>
              <Text variant="small">{folderName(piece.footageFolder)}</Text>
              <Text variant="caption" tone="muted">{all} {all === 1 ? 'file' : 'files'}{open ? ` · ${open} not linked yet` : all ? ' · all linked' : ''}. CDE links to these files; it never copies them.</Text>
            </>
          ) : (
            <>
              <Text variant="small" tone="secondary">No {word} folder yet</Text>
              <Text variant="caption" tone="muted">Choose the folder your {photo ? 'photos' : 'camera or phone clips'} go into. CDE links to the files there and never copies them.</Text>
            </>
          )}
        </div>
        {matchable > 0 && (
          <Button size="sm" icon={Link2} disabled={match.isPending} onClick={() => match.mutate(piece.id, { onSuccess: (n) => toast({ text: `Linked ${n} ${n === 1 ? 'file' : 'files'}${photo ? ', in the order they were taken' : ' by name'}.` }) })}>
            {photo ? `Fill in order (${matchable})` : `Match by name (${matchable})`}
          </Button>
        )}
        <Button size="sm" icon={FolderOpen} disabled={choose.isPending} onClick={pick}>{piece.footageFolder ? 'Change folder…' : 'Choose folder…'}</Button>
      </div>
    </ListGroup>
  );
}
