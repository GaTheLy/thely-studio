// Clips and photos are linked from the piece's footage folder by name, never copied.
import type { Db, FootageFile, ID, Piece, Shot } from './types';

const shotsOf = (db: Db, pieceId: ID) => Object.values(db.shots).filter((s) => s.pieceId === pieceId).sort((a, b) => a.order - b.order);

/** Files in the folder that no shot links to yet, oldest first. */
export function unlinkedFiles(db: Db, piece: Piece): FootageFile[] {
  const linked = new Set(shotsOf(db, piece.id).flatMap((s) => s.takes.map((t) => t.clip)));
  return (piece.footage ?? []).filter((f) => !linked.has(f.name)).sort((a, b) => a.at.localeCompare(b.at));
}

/** The shot number a clip's name points to: SC03_T2.mov → 3. */
export const shotNumberIn = (name: string) => {
  const m = /^[a-z]+0*(\d+)(?:[_-]|t\d)/i.exec(name);
  return m?.[1] ? Number(m[1]) : undefined;
};

/**
 * "Match by name" for videos: a clip named like SC03_T2.mov goes to shot 03. Photos have
 * no such names, so they fill the frames that have no photo yet, in the order they were taken.
 */
export function matchFiles(db: Db, piece: Piece): { shotId: ID; file: FootageFile }[] {
  const shots = shotsOf(db, piece.id);
  const files = unlinkedFiles(db, piece);
  if (piece.format === 'photo') {
    const empty = shots.filter((s) => s.takes.length === 0);
    return files.filter((f) => f.kind === 'photo').slice(0, empty.length).flatMap((file, i) => (empty[i] ? [{ shotId: empty[i].id, file }] : []));
  }
  return files.flatMap((file) => {
    const n = shotNumberIn(file.name);
    const shot: Shot | undefined = n ? shots[n - 1] : undefined;
    return shot ? [{ shotId: shot.id, file }] : [];
  });
}

/** "9 files · 4 not linked yet" */
export function folderSummary(db: Db, piece: Piece) {
  const all = piece.footage?.length ?? 0;
  const open = unlinkedFiles(db, piece).length;
  return { all, open };
}

const VIDEO = /\.(mov|mp4|m4v|avi|mkv|mts|m2ts|webm)$/i;
const PHOTO = /\.(jpe?g|png|heic|heif|tiff?|dng|raw|cr2|cr3|nef|arw|webp)$/i;
/** What kind of file a name is, by its extension; anything else isn't footage. */
export const fileKind = (name: string): FootageFile['kind'] | undefined => (VIDEO.test(name) ? 'video' : PHOTO.test(name) ? 'photo' : undefined);
