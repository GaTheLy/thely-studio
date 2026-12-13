// A piece's posts: what can be added to it, with sensible names and times.
import { mainPost, PLATFORM_NAMES } from './board';
import { addDays, datePart } from './dates';
import { FORMAT_PLATFORMS } from './ideas';
import { DEFAULT_POST_TIMES } from './planner';
import type { Db, Output, Piece, Platform } from './types';

export type AddKind = Output['kind'];

export const KIND_NAMES: Record<AddKind, string> = {
  main: 'Another platform',
  'vertical-cut': 'A vertical cut',
  teaser: 'A teaser',
  crosspost: 'A cross-post',
  'text-post': 'A text post',
};

const VERTICAL: Platform[] = ['tiktok', 'reels', 'shorts'];

/** What a piece can add, by format: a long video can have a vertical cut; an article a cross-post. */
export function addableKinds(piece: Piece): AddKind[] {
  const kinds: AddKind[] = ['main', 'teaser'];
  if (piece.format === 'long-video') kinds.push('vertical-cut');
  if (piece.format === 'article') kinds.push('crosspost');
  if (piece.format === 'carousel' || piece.format === 'photo') kinds.push('text-post');
  return kinds;
}

/** The platforms a kind can go to, leaving out ones the piece already posts that way. */
export function platformsFor(db: Db, piece: Piece, kind: AddKind): Platform[] {
  const outs = Object.values(db.outputs).filter((o) => o.pieceId === piece.id);
  const taken = new Set(outs.filter((o) => o.kind === kind).map((o) => o.platform));
  const all: Record<AddKind, Platform[]> = {
    main: FORMAT_PLATFORMS[piece.format],
    'vertical-cut': VERTICAL,
    teaser: ['linkedin', 'instagram', 'tiktok'],
    crosspost: ['medium', 'linkedin'],
    'text-post': ['linkedin'],
  };
  return all[kind].filter((p) => !taken.has(p));
}

export const outputLabel = (kind: AddKind, platform: Platform) =>
  kind === 'main' ? PLATFORM_NAMES[platform]
  : kind === 'vertical-cut' ? 'Vertical cut'
  : kind === 'teaser' ? `${PLATFORM_NAMES[platform]} teaser`
  : kind === 'crosspost' ? `${PLATFORM_NAMES[platform]} cross-post`
  : `${PLATFORM_NAMES[platform]} text post`;

/**
 * A new post's name, date and link. It takes the main post's day (a vertical cut the day after,
 * a teaser the day before, a cross-post two days after), at the platform's usual time.
 */
export function newOutput(db: Db, piece: Piece, kind: AddKind, platform: Platform): Omit<Output, 'id'> {
  const main = mainPost(db, piece.id);
  const day = main?.scheduledAt ? datePart(main.scheduledAt) : piece.targetDate;
  const shift = { main: 0, 'vertical-cut': 1, teaser: -1, crosspost: 2, 'text-post': 0 }[kind];
  return {
    pieceId: piece.id,
    platform,
    kind,
    label: outputLabel(kind, platform),
    status: 'draft',
    scheduledAt: day ? `${addDays(day, shift)}T${DEFAULT_POST_TIMES[platform]}` : undefined,
    linksTo: kind === 'teaser' || kind === 'crosspost' ? main?.id : undefined,
  };
}

/** Why a post can't be removed, if it can't: the last main post, or one another post links to. */
export function cantRemove(db: Db, output: Output): string | undefined {
  const outs = Object.values(db.outputs).filter((o) => o.pieceId === output.pieceId);
  const linked = outs.find((o) => o.linksTo === output.id);
  if (linked) return `The ${linked.label} links to this post. Remove that first.`;
  if (output.kind === 'main' && outs.filter((o) => o.kind === 'main').length === 1) return 'A piece needs one main post.';
  if (output.status === 'posted') return 'This post is already out.';
  return undefined;
}

export const VERTICAL_PLATFORMS = VERTICAL;
