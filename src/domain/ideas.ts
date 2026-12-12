import { addDays, datePart, daysBetween } from './dates';
import type { BriefKey, Db, Format, ID, Idea, IdeaBrief, ISODate, ISODateTime, PlanIdea, ScriptBlock, ShelfLife } from './types';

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

export const SHELF_LABELS: Record<ShelfLife, string> = { 'this-week': 'Post this week', 'few-weeks': 'Next few weeks', evergreen: 'Evergreen' };

export const emptyBrief = (): IdeaBrief => ({ fields: {}, sources: [], learnFrom: [], needs: [], sequels: [] });

/** "4 of 6": brief fields for this format that have text. */
export function briefProgress(idea: Idea) {
  const keys = briefFields(idea.format);
  return { done: keys.filter((k) => idea.brief.fields[k]?.text.trim()).length, total: keys.length };
}

export type IdeaStatus = 'new' | 'developing' | 'planned' | 'posted' | 'skipped';
export const IDEA_STATUS_LABELS: Record<IdeaStatus, string> = { new: 'New', developing: 'Developing', planned: 'In a plan', posted: 'Posted', skipped: 'Skipped' };

/** Stored status, plus what the plan and the piece say: in a draft plan or queued = planned; published = posted. */
export function ideaStatus(idea: Idea, db: Db): IdeaStatus {
  const piece = idea.pieceId ? db.pieces[idea.pieceId] : undefined;
  if (piece?.stage === 'published') return 'posted';
  if (piece) return 'planned';
  if (Object.values(db.plans).some((p) => p.status === 'draft' && p.slots.some((s) => s.ideaId === idea.id))) return 'planned';
  return idea.status;
}

/** A this-week idea whose reason is more than a week old has gone stale. */
export const isStale = (idea: Idea, today: ISODate) =>
  idea.shelfLife === 'this-week' && !!idea.whyNow && daysBetween(datePart(idea.whyNow.at), today) > 7;

/** Order for planning: this week first, then few weeks, then evergreen; newest reason first. */
export function planOrder(ideas: Idea[]) {
  const rank: Record<ShelfLife, number> = { 'this-week': 0, 'few-weeks': 1, evergreen: 2 };
  return [...ideas].sort((a, b) => rank[a.shelfLife] - rank[b.shelfLife] || (b.whyNow?.at ?? '').localeCompare(a.whyNow?.at ?? ''));
}

export function toPlanIdea(idea: Idea, db: Db): PlanIdea {
  const pillar = db.settings.strategy.pillars.find((p) => p.id === idea.pillarId);
  return { title: idea.title, format: idea.format, platforms: idea.platforms, findIds: idea.findIds, ideaId: idea.id, weekday: pillar?.weekday };
}

/**
 * A script that starts from the brief, written by the agent (so it can still rewrite
 * it until the user types): hook, main content in paragraphs, close. Articles open with
 * the outline as headings.
 */
export function scriptFromBrief(idea: Idea, newId: (p: string) => ID): ScriptBlock[] {
  const f = idea.brief.fields;
  const block = (b: Partial<ScriptBlock>): ScriptBlock => ({ id: newId('sb'), audio: '', author: 'agent', userEdited: false, ...b });
  const out: ScriptBlock[] = [];
  if (f.hook?.text.trim()) out.push(block({ section: 'Hook' }), block({ audio: f.hook.text.trim() }));
  if (idea.format === 'article' && f.outline?.text.trim()) {
    for (const line of f.outline.text.split('\n').map((l) => l.replace(/^[-*\d.\s]+/, '').trim()).filter(Boolean)) out.push(block({ section: line }));
  }
  if (f.story?.text.trim()) {
    out.push(block({ section: 'Main content' }));
    for (const para of f.story.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) out.push(block({ audio: para }));
  }
  if (f.close?.text.trim()) out.push(block({ section: 'Close' }), block({ audio: f.close.text.trim() }));
  return out;
}

/** Prep before a post: open Needs two days ahead, open reading three days ahead. */
export function prepTasks(idea: Idea, publishDate: ISODate): { title: string; due: ISODateTime }[] {
  return [
    ...idea.brief.learnFrom.filter((l) => !l.done).map((l) => ({ title: `Read: ${l.title}`, due: `${addDays(publishDate, -3)}T09:00` })),
    ...idea.brief.needs.filter((n) => !n.done).map((n) => ({ title: n.text, due: `${addDays(publishDate, -2)}T09:00` })),
  ];
}
