import { availableHours, pieceHoursInWeek } from './capacity';
import { addDays, datePart, fmtDay, fmtRange, inRange } from './dates';
import { familyOf } from './format';
import type { Db, Format, ID, ISODate, Platform, PlanSlot, PlannedWork, Plan } from './types';

export interface PlanIdea {
  title: string;
  format: Format;
  platforms: Platform[];
  findIds: ID[];
  extraOutputs?: PlanSlot['extraOutputs'];
}

export interface PlanProposal {
  slots: Omit<PlanSlot, 'id'>[];
  notes: string[];
  planned: number;
  available: number;
}

/** Reminder times per platform when a plan is queued. */
export const DEFAULT_POST_TIMES: Record<Platform, string> = {
  youtube: '19:00',
  tiktok: '12:00',
  reels: '12:00',
  shorts: '18:00',
  instagram: '12:00',
  linkedin: '08:30',
  medium: '08:30',
};

const half = (h: number) => Math.round(h * 2) / 2;

/**
 * How a format's hours split into days of work. Long video: a shoot (a third of the
 * hours), edit days sharing the rest, then an export day. Short video: shoot, then edit.
 * Photo: one shoot. Articles and carousels have no blocks; their hours count by date.
 */
export function workItems(format: Format, hours: number, spreadDays: number): { kind: PlannedWork['kind']; hours: number }[] {
  if (format === 'article' || format === 'carousel') return [];
  if (familyOf(format) === 'photo' || spreadDays <= 1) return [{ kind: 'shoot', hours }];
  if (spreadDays === 2) return [{ kind: 'shoot', hours: half(hours / 2) }, { kind: 'edit', hours: hours - half(hours / 2) }];
  const shoot = half(hours / 3);
  const editDays = spreadDays - 2;
  const base = Math.floor(((hours - shoot) / editDays) * 2) / 2;
  const edits = Array.from({ length: editDays }, () => base);
  let left = hours - shoot - base * editDays;
  for (let i = 0; left > 0; i = (i + 1) % editDays, left -= 0.5) edits[i] = (edits[i] ?? 0) + 0.5;
  return [{ kind: 'shoot', hours: shoot }, ...edits.map((h) => ({ kind: 'edit' as const, hours: h })), { kind: 'export-due', hours: 0 }];
}

/**
 * Fills a week with ideas, in order. Skips days off, keeps one piece's work per day,
 * one main post per day, pushes long pieces past the week when there isn't time,
 * and stops when the next idea won't fit. Every move gets a plain note.
 */
export function proposePlan(req: { weekStart: ISODate; ideas: PlanIdea[] }, db: Db, today: ISODate): PlanProposal {
  const { weekStart } = req;
  const weekEnd = addDays(weekStart, 6);
  const off = new Set(db.settings.daysOff);
  const available = availableHours(weekStart, db);
  const notes: string[] = [];

  for (let d = weekStart; d <= weekEnd; d = addDays(d, 1)) {
    if (off.has(d)) notes.push(`${fmtDay(d)} kept free, it's a day off.`);
  }
  for (const p of Object.values(db.pieces)) {
    if (p.targetDate && inRange(p.targetDate, weekStart, weekEnd) && p.stage !== 'published') {
      notes.push(`${fmtDay(p.targetDate)} already has "${p.title}", ${pieceHoursInWeek(p, weekStart, db)} h left.`);
    }
  }

  const workDays = new Set(Object.values(db.blocks).filter((b) => b.hours > 0).map((b) => b.date));
  const postDays = new Set(Object.values(db.outputs).flatMap((o) => (o.scheduledAt ? [datePart(o.scheduledAt)] : [])));
  const open = (d: ISODate) => d > today && !off.has(d);
  const next = (from: ISODate, ok: (d: ISODate) => boolean) => {
    let d = from;
    for (let i = 0; i < 90 && !ok(d); i++) d = addDays(d, 1);
    return d;
  };

  const slots: PlanProposal['slots'] = [];
  let planned = 0;

  for (const idea of req.ideas) {
    const dur = db.settings.durations[idea.format];
    const items = workItems(idea.format, dur.hours, dur.spreadDays);
    const work: PlannedWork[] = [];
    let thisWeek = 0;
    let cursor = weekStart;

    for (const item of items) {
      const date = next(cursor, (d) => {
        if (!open(d) || (item.hours > 0 && workDays.has(d))) return false;
        return !inRange(d, weekStart, weekEnd) || planned + thisWeek + item.hours <= available;
      });
      work.push({ kind: item.kind, date, hours: item.hours });
      if (inRange(date, weekStart, weekEnd)) thisWeek += item.hours;
      cursor = addDays(date, 1);
    }

    const firstPost = items.length > 0 ? cursor : addDays(weekStart, dur.spreadDays);
    const publishDate = next(firstPost, (d) => open(d) && !postDays.has(d));
    if (items.length === 0 && inRange(publishDate, weekStart, weekEnd)) thisWeek = dur.hours;

    if (planned + thisWeek > available) {
      notes.push(`Stopped at ${slots.length} pieces. "${idea.title}" would take the week past ${available} h.`);
      break;
    }

    if (publishDate > weekEnd) {
      const shoot = work.find((w) => w.kind === 'shoot');
      const edits = work.filter((w) => w.kind === 'edit');
      const skipped = [...off].filter((d) => shoot && d > shoot.date && d < publishDate).sort();
      const first = edits[0];
      const last = edits[edits.length - 1];
      notes.push(
        `"${idea.title}" takes ${dur.hours} h over ${dur.spreadDays} days, so it goes out ${fmtDay(publishDate, true)}` +
          (shoot ? `: shoot ${fmtDay(shoot.date)}` : '') +
          (first && last ? `, edit ${fmtRange(first.date, last.date)}` : '') +
          (skipped.length ? `. ${skipped.map((d) => fmtDay(d)).join(' and ')} ${skipped.length > 1 ? 'are days' : 'is a day'} off.` : '.'),
      );
    }

    work.filter((w) => w.hours > 0).forEach((w) => workDays.add(w.date));
    postDays.add(publishDate);
    planned += thisWeek;
    slots.push({
      publishDate,
      format: idea.format,
      title: idea.title,
      platforms: idea.platforms,
      hoursThisWeek: thisWeek,
      work,
      findIds: idea.findIds,
      extraOutputs: idea.extraOutputs,
    });
  }

  return { slots, notes, planned, available };
}

export const planHours = (plan: Pick<Plan, 'slots'>) => plan.slots.reduce((s, x) => s + x.hoursThisWeek, 0);

export interface OverloadOption { id: 'smaller' | 'swap' | 'anyway'; title: string; consequence: string }

/** Would adding this idea overload the week? If so, offer choices; never apply anything. */
export function checkOverload(plan: Pick<Plan, 'slots' | 'weekStart'>, change: { add: PlanIdea }, db: Db) {
  const planned = planHours(plan);
  const available = availableHours(plan.weekStart, db);
  const hours = db.settings.durations[change.add.format].hours;
  const plannedAfter = planned + hours;
  const options: OverloadOption[] = [];
  if (plannedAfter > available) {
    const short = db.settings.durations.short.hours;
    if (change.add.format !== 'short' && planned + short <= available) {
      options.push({ id: 'smaller', title: 'Make it a short instead', consequence: `${planned + short} h planned of ${available} h.` });
    }
    const last = plan.slots[plan.slots.length - 1];
    if (last && plannedAfter - last.hoursThisWeek <= available) {
      options.push({ id: 'swap', title: `Swap it for "${last.title}"`, consequence: `${plannedAfter - last.hoursThisWeek} h planned. "${last.title}" goes back to your inbox.` });
    }
    options.push({ id: 'anyway', title: 'Add it anyway', consequence: `${plannedAfter} h planned of ${available} h. The week runs over.` });
  }
  return { ok: plannedAfter <= available, plannedAfter, available, options };
}
