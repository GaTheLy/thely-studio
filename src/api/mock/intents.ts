// Reading what the user typed, for the scripted agent. Deterministic and forgiving.
import { mainPost } from '../../domain/board';
import { addDays, timePart, weekday } from '../../domain/dates';
import type { Db, ID, ISODate, ISODateTime, PlanIdea } from '../../domain/types';

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const STOP = new Set(['the', 'video', 'post', 'piece', 'one', 'that', 'this', 'my', 'and', 'for', 'a', 'to', 'of', 'i']);
const OUTPUT_WORDS: Record<string, (label: string, platform: string) => boolean> = {
  teaser: (l) => /teaser/i.test(l),
  vertical: (l) => /vertical/i.test(l),
  tiktok: (_, p) => p === 'tiktok',
  reels: (_, p) => p === 'reels',
  shorts: (_, p) => p === 'shorts',
  linkedin: (_, p) => p === 'linkedin',
  instagram: (_, p) => p === 'instagram',
  youtube: (_, p) => p === 'youtube',
};

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));

/** The date after `today` that the words name: "tomorrow", "Friday", "Sat 19", "19 Dec", "19". */
export function parseDay(text: string, today: ISODate): ISODate | undefined {
  const t = text.toLowerCase();
  if (/\btomorrow\b/.test(t)) return addDays(today, 1);
  const dayName = DAYS.findIndex((d) => new RegExp(`\\b${d}[a-z]*\\b`).test(t));
  const month = MONTHS.findIndex((m) => new RegExp(`\\b${m}[a-z]*\\b`).test(t));
  const num = /\b(\d{1,2})(st|nd|rd|th)?\b(?![:.]\d)/.exec(t.replace(/\b\d{1,2}[:.]\d{2}\b/g, ''))?.[1];
  for (let i = 1; i <= 400; i++) {
    const d = addDays(today, i);
    if (dayName >= 0 && weekday(d) !== dayName) continue;
    if (num && Number(d.slice(8)) !== Number(num)) continue;
    if (month >= 0 && Number(d.slice(5, 7)) !== month + 1) continue;
    if (dayName >= 0 || num) return d;
  }
  return undefined;
}

/** "at 10:00", "10.30", "7pm" → "HH:MM". */
export function parseTime(text: string): string | undefined {
  const t = text.toLowerCase();
  const hm = /\b(\d{1,2})[:.](\d{2})\b/.exec(t);
  if (hm) return `${hm[1]?.padStart(2, '0')}:${hm[2]}`;
  const ap = /\b(\d{1,2})\s?(am|pm)\b/.exec(t);
  if (!ap) return undefined;
  const h = (Number(ap[1]) % 12) + (ap[2] === 'pm' ? 12 : 0);
  return `${String(h).padStart(2, '0')}:00`;
}

export type MoveIntent =
  | { ok: true; outputId: ID; to: ISODateTime }
  | { ok: false; reason: 'piece' | 'date' | 'unscheduled' };

/** "Move the backprop explanation to Saturday" → which post, and when. `null` if it isn't a move. */
export function parseMove(text: string, db: Db, today: ISODate): MoveIntent | null {
  const m = /^\s*(?:please\s+)?(?:move|reschedule|push)\s+(.+?)\s+to\s+(.+?)\s*[.!?]?\s*$/i.exec(text);
  if (!m) return null;
  const [, what = '', when = ''] = m;
  const asked = words(what);

  let best: { id: ID; score: number } | undefined;
  let tie = false;
  for (const p of Object.values(db.pieces)) {
    if (p.stage === 'published') continue;
    const title = new Set(words(p.title));
    const score = asked.filter((w) => title.has(w)).length;
    if (!score) continue;
    if (!best || score > best.score) [best, tie] = [{ id: p.id, score }, false];
    else if (score === best.score) tie = true;
  }
  if (!best || tie) return { ok: false, reason: 'piece' };

  const pieceId = best.id;
  const wanted = asked.find((w) => OUTPUT_WORDS[w]);
  const output = wanted
    ? Object.values(db.outputs).find((o) => o.pieceId === pieceId && OUTPUT_WORDS[wanted]?.(o.label, o.platform))
    : mainPost(db, pieceId);
  if (!output?.scheduledAt) return { ok: false, reason: 'unscheduled' };

  const day = parseDay(when, today);
  if (!day) return { ok: false, reason: 'date' };
  return { ok: true, outputId: output.id, to: `${day}T${parseTime(when) ?? timePart(output.scheduledAt)}` };
}

export const isYes = (t: string) => /^\s*(yes|yep|yeah|ok|okay|sure|do it|move it anyway|go ahead)\b/i.test(t);
export const isNo = (t: string) => /^\s*(no|nope|cancel|leave it|don'?t)\b/i.test(t);

const FORMAT_WORDS: [RegExp, PlanIdea['format']][] = [
  [/\b(long video|youtube video|video)\b/i, 'long-video'],
  [/\b(short|reel|tiktok)\b/i, 'short'],
  [/\b(carousel)\b/i, 'carousel'],
  [/\b(photo|picture)\b/i, 'photo'],
  [/\b(article|linkedin post|post)\b/i, 'article'],
];

/** Words that only say when: "on Wednesday", "for Sat 19", "on 19 Dec". */
const WHEN = /^(?:on|for|the|next|this|tomorrow|(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\.?|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\.?|january|february|march|april|june|july|august|september|october|november|december|\d{1,2}(?:st|nd|rd|th)?,?)$/i;

/** "a desk tour video on Wednesday" → the what and the day. A trailing "on …" that isn't a day stays in the what. */
function splitWhen(text: string, today: ISODate): { what: string; day?: ISODate } {
  const when = /^.*\s((?:on|for)\s+.+)$/i.exec(text)?.[1];
  const day = when && when.split(/\s+/).every((w) => WHEN.test(w)) ? parseDay(when, today) : undefined;
  return day && when ? { what: text.slice(0, -when.length), day } : { what: text };
}

/**
 * "Add a desk tour video on Wednesday" → { title: "Desk tour", format: "long-video", day: "2026-12-16" }.
 * `null` if it isn't an add. It needs a format word, so a reply like "Add it anyway" isn't a new idea.
 */
export function parseAdd(text: string, today: ISODate): { title: string; format: PlanIdea['format']; day?: ISODate } | null {
  const m = /^\s*(?:please\s+)?(?:can you\s+)?(?:also\s+)?add\b\s*(.*?)\s*[.!?]?\s*$/i.exec(text);
  if (!m) return null;
  const { what, day } = splitWhen(m[1] ?? '', today);
  const format = FORMAT_WORDS.find(([re]) => re.test(what))?.[1];
  if (!format) return null;
  const title = what
    .replace(/\b(an?|another|one more|the)\b/gi, ' ')
    .replace(/\b(long video|youtube video|video|short|reel|tiktok|carousel|photo|picture|article|linkedin post|post)\b/gi, ' ')
    .replace(/\b(too|as well|to (the|my|this) plan|this week|next week)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { title: title ? title.charAt(0).toUpperCase() + title.slice(1) : '', format, ...(day ? { day } : {}) };
}

/** 'Make "Eigenvectors, explained" a short for Thursday' → the idea's title, the format and the day. `null` if it isn't one. */
export function parseMake(text: string, today: ISODate): { title: string; format: PlanIdea['format']; day?: ISODate } | null {
  const m = /^\s*(?:please\s+)?make\s+["“](.+?)["”]\s+(?:as\s+)?an?\s+(.+?)\s*[.!?]?\s*$/i.exec(text);
  if (!m?.[1]) return null;
  const { what, day } = splitWhen(m[2] ?? '', today);
  const format = FORMAT_WORDS.find(([re]) => re.test(what))?.[1];
  return format ? { title: m[1], format, ...(day ? { day } : {}) } : null;
}

/** A find named in quotes: 'Tell me about "Eigenvectors, explained…"'. */
export const quotedTitle = (text: string) => /["“](.+?)["”]/.exec(text)?.[1];
