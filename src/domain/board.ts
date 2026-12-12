import { addDays, datePart } from './dates';
import { familyOf } from './format';
import { STAGES, type ISODate, type Output, type Piece, type Platform, type Stage } from './types';

/** Published pieces leave the board this many days after their last post. */
export const PUBLISHED_WINDOW_DAYS = 7;

export function boardColumns(pieces: Piece[], outputs: Output[], today: ISODate): Record<Stage, Piece[]> {
  const cols = Object.fromEntries(STAGES.map((s) => [s, [] as Piece[]])) as Record<Stage, Piece[]>;
  const since = addDays(today, -PUBLISHED_WINDOW_DAYS);
  const lastPost = (p: Piece) =>
    outputs.filter((o) => o.pieceId === p.id && o.scheduledAt).map((o) => datePart(o.scheduledAt ?? '')).sort().pop() ?? p.targetDate ?? '';
  for (const p of pieces) {
    if (p.stage === 'published' && lastPost(p) < since) continue;
    cols[p.stage].push(p);
  }
  for (const s of STAGES) cols[s].sort((a, b) => (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999'));
  return cols;
}

export type PieceTab = 'script' | 'draft' | 'shots' | 'edit' | 'publish' | 'research' | 'results';

export function pieceTabs(piece: Piece): PieceTab[] {
  const tabs: PieceTab[] = [];
  if (piece.format === 'article') tabs.push('draft');
  else if (piece.scriptStyle !== 'none') tabs.push('script');
  if (piece.hasShotList && piece.format !== 'article') tabs.push('shots');
  if (familyOf(piece.format) === 'video') tabs.push('edit');
  tabs.push('publish', 'research');
  if (piece.stage === 'published') tabs.push('results');
  return tabs;
}

/** The tab a board card opens on, matching the piece's stage. */
export function defaultTab(piece: Piece): PieceTab {
  const tabs = pieceTabs(piece);
  const want: Record<Stage, PieceTab[]> = {
    queued: ['script', 'draft', 'shots'],
    writing: ['script', 'draft', 'shots'],
    production: ['shots', 'script', 'draft'],
    editing: ['edit', 'publish'],
    scheduled: ['publish'],
    published: ['results'],
  };
  return want[piece.stage].find((t) => tabs.includes(t)) ?? tabs[0] ?? 'publish';
}

export const PLATFORM_NAMES: Record<Platform, string> = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  reels: 'Reels',
  shorts: 'Shorts',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  medium: 'Medium',
};

const list = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** "YouTube, plus a vertical cut and a LinkedIn teaser" */
export function outputsLabel(outputs: Output[]): string {
  const mains = [...new Set(outputs.filter((o) => o.kind === 'main').map((o) => PLATFORM_NAMES[o.platform]))];
  const names = Object.values(PLATFORM_NAMES);
  // "Vertical cut" → "a vertical cut", but "LinkedIn teaser" keeps its capital.
  const extras = [...new Set(outputs.filter((o) => o.kind !== 'main').map((o) => o.label))].map(
    (l) => `a ${names.includes(l.split(' ')[0] ?? '') ? l : l.toLowerCase()}`,
  );
  if (!mains.length) return list(extras);
  return extras.length ? `${list(mains)}, plus ${list(extras)}` : list(mains);
}
