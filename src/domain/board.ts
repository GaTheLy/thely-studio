import { addDays, count, datePart, fmtDay, timePart } from './dates';
import { familyOf } from './format';
import { wordCount } from './script';
import { STAGES, type Db, type ISODate, type Output, type Piece, type Platform, type Stage } from './types';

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

export type PieceTab = 'script' | 'draft' | 'shots' | 'photos' | 'edit' | 'publish' | 'research' | 'results';

export const TAB_NAMES: Record<PieceTab, string> = { script: 'Script', draft: 'Draft', shots: 'Shot list', photos: 'Photos', edit: 'Edit', publish: 'Publish kit', research: 'Research', results: 'Results' };

/** Every tab this piece's format can have, in order. Which ones are open depends on its stage. */
export function pieceTabs(piece: Piece): PieceTab[] {
  const tabs: PieceTab[] = ['research'];
  // A photo post is photos and a caption: one Photos tab, no script or shot list.
  if (piece.format === 'photo') return [...tabs, 'photos', 'publish', 'results'];
  if (piece.format === 'article') tabs.push('draft');
  else if (piece.scriptStyle !== 'none') tabs.push('script');
  if (piece.hasShotList && piece.format !== 'article') tabs.push('shots');
  if (familyOf(piece.format) === 'video') tabs.push('edit');
  tabs.push('publish', 'results');
  return tabs;
}

/** The stage a tab opens at. Earlier tabs stay open after the piece moves on. */
export const TAB_OPENS: Record<PieceTab, Stage> = {
  research: 'queued', script: 'writing', draft: 'writing', shots: 'production', photos: 'production', edit: 'editing', publish: 'scheduled', results: 'published',
};

/**
 * The piece's stages, like a waterfall. Each format skips stages it has no work for:
 * no script, no Writing; no shot list, no Production; not a video, no Editing.
 */
export function stageFlow(piece: Piece): Stage[] {
  const tabs = pieceTabs(piece);
  return STAGES.filter((s) => s === 'queued' || s === 'scheduled' || s === 'published' || tabs.some((t) => TAB_OPENS[t] === s));
}

const rank = (s: Stage) => STAGES.indexOf(s);

/** The next stage in this piece's flow, if any. */
export const nextStage = (piece: Piece): Stage | undefined => {
  const flow = stageFlow(piece);
  return flow[flow.indexOf(piece.stage) + 1];
};

/** Forward one step at a time; back to any earlier stage (nothing is lost going back). */
export function canMoveStage(piece: Piece, to: Stage): boolean {
  const flow = stageFlow(piece);
  if (!flow.includes(to) || to === piece.stage) return false;
  return rank(to) < rank(piece.stage) || to === nextStage(piece);
}

/**
 * Packaging-first (P0.3): creation and packaging tabs (including Publish kit) are open from
 * Queued so creators can draft titles, thumbnails, and hooks before scripting; Results stays
 * locked until the piece is Published.
 */
export const tabOpen = (piece: Piece, tab: PieceTab): boolean =>
  pieceTabs(piece).includes(tab) && (tab !== 'results' || piece.stage === 'published');

export const openTabs = (piece: Piece): PieceTab[] => pieceTabs(piece).filter((t) => tabOpen(piece, t));

/** "I posted it" only enables once the piece has reached Editing, Scheduled, or Published. */
export const canMarkPosted = (piece: Piece): boolean =>
  piece.stage === 'editing' || piece.stage === 'scheduled' || piece.stage === 'published';

/** The tab a board card opens on: the stage's primary tab so creators land where their work is. */
export function defaultTab(piece: Piece): PieceTab {
  return pieceTabs(piece).filter((t) => rank(TAB_OPENS[t]) <= rank(piece.stage)).at(-1) ?? 'research';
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

export const STAGE_NAMES: Record<Stage, string> = {
  queued: 'Queued',
  writing: 'Writing',
  production: 'Production',
  editing: 'Editing',
  scheduled: 'Scheduled',
  published: 'Published',
};

/** The main post's date and time, if it has one. */
export const mainPost = (db: Db, pieceId: string) =>
  Object.values(db.outputs)
    .filter((o) => o.pieceId === pieceId && o.kind === 'main' && o.scheduledAt)
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))[0];

/** The mono line on a board card: what stage it's at, in numbers and dates. */
export function cardMeta(piece: Piece, db: Db): string {
  const main = mainPost(db, piece.id);
  const mainDate = main?.scheduledAt ? datePart(main.scheduledAt) : undefined;
  const blocks = Object.values(db.blocks).filter((b) => b.pieceId === piece.id).sort((a, b) => a.date.localeCompare(b.date));
  const shoot = blocks.find((b) => b.kind === 'shoot');
  const script = db.scripts[piece.id];
  const shots = Object.values(db.shots).filter((s) => s.pieceId === piece.id);
  const day = (d: string) => fmtDay(d, mainDate !== undefined && d.slice(0, 7) !== (shoot?.date ?? mainDate).slice(0, 7));
  const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' · ');

  switch (piece.stage) {
    case 'queued': {
      if (shoot && mainDate && mainDate > addDays(shoot.date, 2)) return join(`Shoot ${fmtDay(shoot.date)}`, `out ${day(mainDate)}`);
      const target = piece.targetDate ?? mainDate;
      return target ? join(`Target ${fmtDay(target)}`, shoot && `shoot ${fmtDay(shoot.date).slice(0, 3)}`) : 'No date yet';
    }
    case 'writing': {
      const blocksIn = script?.blocks ?? [];
      const pending = blocksIn.filter((b) => b.change?.kind === 'delete').length;
      const words = blocksIn.reduce((n, b) => n + wordCount(b.audio), 0);
      if (piece.format === 'article') {
        const sections = blocksIn.filter((b) => b.section && !b.audio.trim()).length;
        return words === 0 ? `Outline · ${count(sections, 'section')}` : `Drafting · ${count(words, 'word')}`;
      }
      return join('Scripting', script && `v${script.version}`, pending > 0 && `${count(pending, 'edit')} to review`);
    }
    case 'production':
      if (piece.format === 'photo' || piece.format === 'carousel') return `Shot list · ${count(shots.length, 'shot')}`;
      return join(shoot && `Shoot ${fmtDay(shoot.date)}`, shots.length > 0 && `${shots.filter((s) => s.done).length} of ${count(shots.length, 'shot')} filmed`);
    case 'editing': {
      const exp = blocks.find((b) => b.kind === 'export-due');
      const missing = shots.filter((s) => !s.done).length;
      return join(missing > 0 && `${missing} ${missing === 1 ? 'shot' : 'shots'} missing`, exp ? `export ${fmtDay(exp.date)}` : mainDate && `out ${fmtDay(mainDate)}`);
    }
    case 'scheduled': {
      if (!main?.scheduledAt || !mainDate) return 'No date yet';
      const reminders = Object.values(db.outputs).some((o) => o.pieceId === piece.id && o.status === 'reminder-set');
      return join(fmtDay(mainDate), timePart(main.scheduledAt), reminders && 'reminder set');
    }
    case 'published':
      return mainDate ? `Out ${fmtDay(mainDate)}` : 'Out';
  }
}
