// Ideas and their formats, and the handoff: how one format of an idea becomes a piece.
import { addDays } from './dates';
import type { Author, BriefKey, Db, Format, FormatBrief, ID, Idea, IdeaBrief, IdeaFormat, ISODate, ISODateTime, Piece, PlanIdea, Platform, ScriptBlock } from './types';

/** Brief fields per format, in reading order. */
const FIELDS: Record<Format, BriefKey[]> = {
  'long-video': ['hook', 'story', 'thumbnail', 'broll', 'close', 'caption'],
  short: ['hook', 'story', 'broll', 'close', 'caption'],
  article: ['hook', 'outline', 'story', 'close', 'caption'],
  carousel: ['hook', 'story', 'visual', 'close', 'caption'],
  photo: ['hook', 'visual', 'caption'],
};
export const briefFields = (format: Format) => FIELDS[format];

export const BRIEF_LABELS: Record<BriefKey, string> = {
  hook: 'Hook',
  story: 'Main content',
  outline: 'Outline',
  visual: 'Visual',
  thumbnail: 'Thumbnail',
  broll: 'B-roll ideas',
  close: 'Close question',
  caption: 'Caption',
};

/**
 * Where each format can go. A short is one vertical video, so it goes to the vertical
 * platforms (and LinkedIn takes native video); an article never goes to TikTok.
 */
export const FORMAT_PLATFORMS: Record<Format, Platform[]> = {
  'long-video': ['youtube'],
  short: ['tiktok', 'reels', 'shorts', 'linkedin'],
  article: ['linkedin', 'medium'],
  carousel: ['instagram', 'linkedin'],
  photo: ['instagram', 'linkedin'],
};

export const emptyBrief = (): IdeaBrief => ({ sources: [], learnFrom: [], needs: [], sequels: [] });
export const emptyFormatBrief = (): FormatBrief => ({ fields: {} });

export const formatOf = (idea: Idea, formatId?: ID): IdeaFormat | undefined => idea.formats.find((f) => f.id === formatId);

/** "4 of 6": brief fields for this format that have text. */
export function briefProgress(f: IdeaFormat) {
  const keys = briefFields(f.format);
  return { done: keys.filter((k) => f.brief.fields[k]?.text.trim()).length, total: keys.length };
}

/** Where one format of an idea stands: still in the bank, in a draft plan, or a piece on the board. */
export type FormatState = { kind: 'bank' } | { kind: 'plan'; planId: ID; date: ISODate } | { kind: 'piece'; piece: Piece };
export function formatState(db: Db, f: IdeaFormat): FormatState {
  const piece = f.pieceId ? db.pieces[f.pieceId] : undefined;
  if (piece) return { kind: 'piece', piece };
  for (const p of Object.values(db.plans)) {
    const slot = p.status === 'draft' ? p.slots.find((s) => s.ideaFormatId === f.id) : undefined;
    if (slot) return { kind: 'plan', planId: p.id, date: slot.publishDate };
  }
  return { kind: 'bank' };
}

/** The formats still to plan: not a piece yet and not in a draft plan. */
export const openFormats = (db: Db, idea: Idea) => idea.formats.filter((f) => formatState(db, f).kind === 'bank');

/** Every format of the idea is a piece (or planned): it moves to "Made into pieces". */
export const fullyMade = (db: Db, idea: Idea) => idea.formats.length > 0 && idea.formats.every((f) => formatState(db, f).kind === 'piece');

/** The idea's pieces, one per format that reached the board. */
export const piecesOf = (db: Db, idea: Idea): Piece[] => idea.formats.flatMap((f) => (f.pieceId && db.pieces[f.pieceId] ? [db.pieces[f.pieceId] as Piece] : []));

/** In a plan or on the board, all of it: nothing left to plan. */
export const inPlan = (idea: Idea, db: Db) => openFormats(db, idea).length === 0;

/** Order for planning: newest reason first; ideas without a find last. */
export const planOrder = (ideas: Idea[]) => [...ideas].sort((a, b) => (b.whyNow?.at ?? '').localeCompare(a.whyNow?.at ?? ''));

export const toPlanIdea = (idea: Idea, f: IdeaFormat): PlanIdea => ({ title: idea.title, format: f.format, platforms: f.platforms, findIds: idea.findIds, ideaId: idea.id, ideaFormatId: f.id });

/** Plan candidates from the bank: every format still to plan, ideas newest first. */
export const bankCandidates = (db: Db): PlanIdea[] => planOrder(Object.values(db.ideas)).flatMap((i) => openFormats(db, i).map((f) => toPlanIdea(i, f)));

/** A brief field's text carries over with its author: what the user wrote stays theirs in the script. */
const owner = (f?: { author: Author; userEdited: boolean }) => ({ author: f?.author ?? 'agent', userEdited: f?.userEdited ?? false });

/**
 * The handoff, part 1: the script starts from the format's brief. Hook, the outline as headings
 * (articles), main content in paragraphs, then the close. Lines from fields the user wrote are
 * the user's (the agent can only suggest on them); the agent's lines it can still refine.
 */
export function scriptFromBrief(f: IdeaFormat, newId: (p: string) => ID): ScriptBlock[] {
  const b = f.brief.fields;
  const block = (x: Partial<ScriptBlock>, from?: BriefKey): ScriptBlock => ({ id: newId('sb'), audio: '', ...owner(from ? b[from] : undefined), ...x });
  const out: ScriptBlock[] = [];
  if (b.hook?.text.trim()) out.push(block({ section: 'Hook' }), block({ audio: b.hook.text.trim() }, 'hook'));
  if (f.format === 'article' && b.outline?.text.trim()) {
    for (const line of b.outline.text.split('\n').map((l) => l.replace(/^[-*\d.\s]+/, '').trim()).filter(Boolean)) out.push(block({ section: line }, 'outline'));
  }
  if (b.story?.text.trim()) {
    out.push(block({ section: 'Main content' }));
    for (const para of b.story.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) out.push(block({ audio: para }, 'story'));
  }
  if (b.close?.text.trim()) out.push(block({ section: 'Close' }), block({ audio: b.close.text.trim() }, 'close'));
  return out;
}

/** The handoff, part 2: the caption for the main posts, and whether the user wrote it. */
export function captionFromBrief(f: IdeaFormat): { caption?: string; userEdited: boolean } {
  const c = f.brief.fields.caption;
  return { caption: c?.text.trim() || undefined, userEdited: !!c?.userEdited };
}

/**
 * The handoff, part 3: reading three days before, needs two days before. They belong to the
 * idea, so only the first format to reach the board gets them.
 */
export function prepTasks(idea: Idea, publishDate: ISODate): { title: string; due: ISODateTime }[] {
  return [
    ...idea.brief.learnFrom.filter((l) => !l.done).map((l) => ({ title: `Read: ${l.title}`, due: `${addDays(publishDate, -3)}T09:00` })),
    ...idea.brief.needs.filter((n) => !n.done).map((n) => ({ title: n.text, due: `${addDays(publishDate, -2)}T09:00` })),
  ];
}
export const firstToBoard = (idea: Idea) => !idea.formats.some((f) => f.pieceId);

/** The other pieces from the same idea: "1 of 3 from Eating out with friends". */
export function siblings(db: Db, piece: Piece): { idea?: Idea; others: Piece[]; index: number; count: number } {
  const idea = piece.ideaId ? db.ideas[piece.ideaId] : undefined;
  const all = idea ? piecesOf(db, idea) : [piece];
  return { idea, others: all.filter((p) => p.id !== piece.id), index: all.findIndex((p) => p.id === piece.id) + 1, count: all.length };
}
