// Ideas, the pieces made from them, and what carries over when an idea is made.
import { addDays } from './dates';
import type { Db, Format, Idea, IdeaBrief, ISODate, ISODateTime, Piece, PlanIdea, Platform } from './types';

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

export const emptyBrief = (): IdeaBrief => ({ prep: [], sources: [] });

/** The pieces made from the idea, in the order they were made. */
export const piecesOf = (db: Db, idea: Idea): Piece[] => Object.values(db.pieces).filter((p) => p.ideaId === idea.id);

/** Something has been made from it: it moves to "Made into pieces". */
export const isMade = (db: Db, idea: Idea) => piecesOf(db, idea).length > 0;

/** Order for planning: newest reason first; ideas without a find last. */
export const planOrder = (ideas: Idea[]) => [...ideas].sort((a, b) => (b.whyNow?.at ?? '').localeCompare(a.whyNow?.at ?? ''));

/** Newest first, by when the idea was added. */
export const newestFirst = (ideas: Idea[]) => [...ideas].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** The ideas filed under a list ('all' for every list), and under a pillar when one is picked. */
export const filterIdeas = (ideas: Idea[], list: string, pillar = '') =>
  ideas.filter((i) => (list === 'all' || i.listIds.includes(list)) && (!pillar || i.pillarId === pillar));

/** Ideas with nothing made yet, newest reason first. */
export const toMake = (db: Db) => planOrder(Object.values(db.ideas).filter((i) => !isMade(db, i)));

export const toPlanIdea = (idea: Idea, format: Format, platforms: Platform[]): PlanIdea => ({ title: idea.title, format, platforms, findIds: idea.findIds, ideaId: idea.id });

/** Platforms for a format: the template's, limited to what that format can go to (else the first it can). */
export function defaultPlatforms(db: Db, format: Format): Platform[] {
  const fit = FORMAT_PLATFORMS[format];
  const t = db.settings.templates[format].platforms.filter((p) => fit.includes(p));
  return t.length ? t : fit.slice(0, 1);
}

/**
 * At the handoff: everything still open in "Before you make it", due two days before the post.
 * It belongs to the idea, so only the first piece made from it gets it.
 */
export function prepTasks(idea: Idea, publishDate: ISODate): { title: string; due: ISODateTime }[] {
  return idea.brief.prep.filter((p) => !p.done).map((p) => ({ title: p.text, due: `${addDays(publishDate, -2)}T09:00` }));
}
export const firstToBoard = (db: Db, idea: Idea) => !isMade(db, idea);

/** The other pieces from the same idea: "1 of 3 from Eating out with friends". */
export function siblings(db: Db, piece: Piece): { idea?: Idea; others: Piece[]; index: number; count: number } {
  const idea = db.ideas[piece.ideaId];
  const all = idea ? piecesOf(db, idea) : [piece];
  return { idea, others: all.filter((p) => p.id !== piece.id), index: all.findIndex((p) => p.id === piece.id) + 1, count: all.length };
}
