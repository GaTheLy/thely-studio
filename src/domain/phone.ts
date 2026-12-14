// What the phone shows: the next shoot, a shoot's shots in the order you film them, and post reminders.
import { addDays, datePart } from './dates';
import { familyOf } from './format';
import type { Db, ID, ISODate, Output, Piece, Platform, Shot, WorkBlock } from './types';

/** Today's shoot, or the next one: the earliest shoot day from today on. */
export function nextShoot(db: Db, today: ISODate): WorkBlock | undefined {
  return Object.values(db.blocks)
    .filter((b) => b.kind === 'shoot' && b.date >= today && db.pieces[b.pieceId])
    .sort((a, b) => `${a.date}${a.time ?? ''}`.localeCompare(`${b.date}${b.time ?? ''}`))[0];
}

/** A shoot's shots in filming order, split into what the camera films and screen recordings. */
export function shootGroups(db: Db, pieceId: ID): { camera: Shot[]; screen: Shot[] } {
  const shots = Object.values(db.shots).filter((s) => s.pieceId === pieceId).sort((a, b) => a.order - b.order);
  return { camera: shots.filter((s) => s.framing !== 'screen'), screen: shots.filter((s) => s.framing === 'screen') };
}

/** The shot to film next: the first with no takes yet, in filming order (camera, then screen). */
export function nextShot(db: Db, pieceId: ID): Shot | undefined {
  const { camera, screen } = shootGroups(db, pieceId);
  return [...camera, ...screen].find((s) => s.takes.length === 0);
}

/**
 * The clip name a take on the phone gets, so "Match by name" on the Mac finds its shot: SC03_T2.mov.
 * It never reuses a name already in the footage folder (`taken`), so no file is overwritten.
 */
export function takeName(shot: Pick<Shot, 'order' | 'takes'>, taken: string[] = []): string {
  const name = (n: number) => `SC${String(shot.order).padStart(2, '0')}_T${n}.mov`;
  let n = shot.takes.length + 1;
  while (taken.includes(name(n))) n++;
  return name(n);
}

/**
 * Post reminders on the phone: posts with a reminder set (rule 8), today's and the coming week's.
 * `unset` counts the week's scheduled posts with no reminder yet, which are set from the Mac.
 */
export function reminders(db: Db, today: ISODate): { today: Output[]; upcoming: Output[]; unset: number } {
  const end = addDays(today, 7);
  const soon = Object.values(db.outputs)
    .filter((o) => o.status !== 'posted' && o.scheduledAt && datePart(o.scheduledAt) >= today && datePart(o.scheduledAt) <= end)
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''));
  const set = soon.filter((o) => o.status === 'reminder-set');
  return {
    today: set.filter((o) => o.scheduledAt && datePart(o.scheduledAt) === today),
    upcoming: set.filter((o) => o.scheduledAt && datePart(o.scheduledAt) > today),
    unset: soon.length - set.length,
  };
}

/** Where "Open …" on a reminder goes: the app the post is made in. Reels post from Instagram, Shorts from YouTube. */
export const POST_APP: Record<Platform, { name: string; url: string }> = {
  youtube: { name: 'YouTube', url: 'https://studio.youtube.com' },
  shorts: { name: 'YouTube', url: 'https://studio.youtube.com' },
  tiktok: { name: 'TikTok', url: 'https://www.tiktok.com/upload' },
  reels: { name: 'Instagram', url: 'https://www.instagram.com' },
  instagram: { name: 'Instagram', url: 'https://www.instagram.com' },
  linkedin: { name: 'LinkedIn', url: 'https://www.linkedin.com' },
  medium: { name: 'Medium', url: 'https://medium.com/new-story' },
};

/** The video file a post goes out with, if it's been exported: the vertical cut for vertical platforms, the master for YouTube. */
export function postVideo(piece: Piece, platform: Platform): string | undefined {
  if (familyOf(piece.format) !== 'video') return undefined;
  const slot = platform === 'youtube' ? 'master' : 'vertical';
  return piece.exports?.[slot]?.name ?? (piece.format === 'short' ? piece.exports?.cut?.name : undefined);
}
