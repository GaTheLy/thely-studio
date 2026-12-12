import { addDays } from './dates';
import type { BriefKey, Db, Format, ID, Idea, IdeaBrief, ISODate, ISODateTime, PlanIdea, ScriptBlock } from './types';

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

export const emptyBrief = (): IdeaBrief => ({ fields: {}, sources: [], learnFrom: [], needs: [], sequels: [] });

/** "4 of 6": brief fields for this format that have text. */
export function briefProgress(idea: Idea) {
  const keys = briefFields(idea.format);
  return { done: keys.filter((k) => idea.brief.fields[k]?.text.trim()).length, total: keys.length };
}

/** In a plan (draft or approved), so not a candidate for another one. */
export const inPlan = (idea: Idea, db: Db) => !!idea.pieceId || Object.values(db.plans).some((p) => p.status === 'draft' && p.slots.some((s) => s.ideaId === idea.id));

/** Order for planning: newest reason first; ideas without a find last. */
export const planOrder = (ideas: Idea[]) => [...ideas].sort((a, b) => (b.whyNow?.at ?? '').localeCompare(a.whyNow?.at ?? ''));

export const toPlanIdea = (idea: Idea): PlanIdea => ({ title: idea.title, format: idea.format, platforms: idea.platforms, findIds: idea.findIds, ideaId: idea.id });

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
