import { availableHours, pieceHoursInWeek } from './capacity';
import { addDays, datePart, fmtDay, fmtRange, inRange, weekday } from './dates';
import { familyOf } from './format';
import type { Db, Format, ISODate, OverloadOption, Plan, PlanIdea, PlanSlot, PlannedWork, Platform } from './types';

export type { PlanIdea } from './types';

export interface PlanProposal {
  slots: Omit<PlanSlot, 'id'>[];
  /** Every note, for the agent's reply. */
  notes: string[];
  /** Just the week's facts (days off, existing commitments), for the plan tray. */
  weekNotes: string[];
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
 * and leaves out ideas that won't fit (with a note), trying the next. Every move gets a plain note.
 * `taken`: slots already in the plan (when adding to it); their days and hours count.
 * `ignoreCapacity`: the user chose "Add it anyway".
 */
export function proposePlan(
  req: { weekStart: ISODate; ideas: PlanIdea[]; taken?: Omit<PlanSlot, 'id'>[]; ignoreCapacity?: boolean },
  db: Db,
  today: ISODate,
): PlanProposal {
  const { weekStart, taken = [], ignoreCapacity = false } = req;
  const weekEnd = addDays(weekStart, 6);
  const off = new Set(db.settings.daysOff);
  const available = availableHours(weekStart, db);
  const notes: string[] = [];

  for (let d = weekStart; d <= weekEnd && taken.length === 0; d = addDays(d, 1)) {
    if (off.has(d)) notes.push(`${fmtDay(d)} kept free, it's a day off.`);
  }
  for (const p of taken.length === 0 ? Object.values(db.pieces) : []) {
    if (p.targetDate && inRange(p.targetDate, weekStart, weekEnd) && p.stage !== 'published') {
      notes.push(`${fmtDay(p.targetDate)} already has "${p.title}", ${pieceHoursInWeek(p, weekStart, db)} h left.`);
    }
  }
  const weekNotes = [...notes];

  const workDays = new Set([...Object.values(db.blocks).filter((b) => b.hours > 0).map((b) => b.date), ...taken.flatMap((s) => s.work.filter((w) => w.hours > 0).map((w) => w.date))]);
  const postDays = new Set([...Object.values(db.outputs).flatMap((o) => (o.scheduledAt ? [datePart(o.scheduledAt)] : [])), ...taken.map((s) => s.publishDate)]);
  const open = (d: ISODate) => d > today && !off.has(d);
  const next = (from: ISODate, ok: (d: ISODate) => boolean) => {
    let d = from;
    for (let i = 0; i < 90 && !ok(d); i++) d = addDays(d, 1);
    return d;
  };

  const slots: PlanProposal['slots'] = [];
  let planned = taken.reduce((s, x) => s + x.hoursThisWeek, 0);

  for (const idea of req.ideas) {
    const dur = db.settings.durations[idea.format];
    const items = workItems(idea.format, dur.hours, dur.spreadDays);
    const work: PlannedWork[] = [];
    let thisWeek = 0;
    let cursor = weekStart;

    for (const item of items) {
      const date = next(cursor, (d) => {
        if (!open(d) || (item.hours > 0 && workDays.has(d))) return false;
        return ignoreCapacity || !inRange(d, weekStart, weekEnd) || planned + thisWeek + item.hours <= available;
      });
      work.push({ kind: item.kind, date, hours: item.hours });
      if (inRange(date, weekStart, weekEnd)) thisWeek += item.hours;
      cursor = addDays(date, 1);
    }

    const firstPost = items.length > 0 ? cursor : addDays(weekStart, dur.spreadDays);
    const free = (d: ISODate) => open(d) && !postDays.has(d);
    // The pillar's weekday first (articles: within this week; work formats: within 3 days, so nothing waits a week), else the next free day.
    let pillarDay: ISODate | undefined;
    for (let d = firstPost; idea.weekday !== undefined && d <= addDays(firstPost, items.length > 0 ? 3 : 6) && !pillarDay; d = addDays(d, 1)) {
      if (weekday(d) === idea.weekday && free(d) && (items.length > 0 || d <= weekEnd)) pillarDay = d;
    }
    const publishDate = pillarDay ?? next(firstPost, free);
    if (items.length === 0 && inRange(publishDate, weekStart, weekEnd)) thisWeek = dur.hours;

    // An idea that doesn't fit is left out, with a note, and the next one is tried.
    if (!ignoreCapacity && planned + thisWeek > available) {
      notes.push(`Left out "${idea.title}": it would take the week past ${available} h.`);
      continue;
    }
    // Only long pieces may go out after the week; anything else that can't go out this week waits for next week's plan.
    if (!ignoreCapacity && publishDate > weekEnd && dur.spreadDays < 3) {
      notes.push(`Left out "${idea.title}": it can't go out before ${fmtDay(weekEnd)} without going over.`);
      continue;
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
      ...(idea.ideaId ? { ideaId: idea.ideaId } : {}),
    });
  }

  return { slots, notes, weekNotes, planned, available };
}

export const planHours = (plan: Pick<Plan, 'slots'>) => plan.slots.reduce((s, x) => s + x.hoursThisWeek, 0);

export type { OverloadOption } from './types';

/**
 * Would adding this idea overload the week? Uses the planner's own placement, so a long
 * video that mostly lands next week only counts the hours it adds this week. If it's
 * over, offer the choices that fit (a short instead, swapping out the last idea) and
 * always "Add it anyway". Never applies anything.
 */
export function checkOverload(plan: Pick<Plan, 'slots' | 'weekStart'>, change: { add: PlanIdea }, db: Db, today: ISODate) {
  const planned = planHours(plan);
  const available = availableHours(plan.weekStart, db);
  const weekEnd = addDays(plan.weekStart, 6);
  // As asked: placed into the week regardless of capacity.
  const crammed = (idea: PlanIdea, taken: Omit<PlanSlot, 'id'>[]) =>
    proposePlan({ weekStart: plan.weekStart, ideas: [idea], taken, ignoreCapacity: true }, db, today).slots[0]?.hoursThisWeek ?? db.settings.durations[idea.format].hours;
  // A choice that works: the planner places it within capacity, and it goes out this week (long pieces may go out later).
  const fitting = (idea: PlanIdea, taken: Omit<PlanSlot, 'id'>[]) => {
    const slot = proposePlan({ weekStart: plan.weekStart, ideas: [idea], taken }, db, today).slots[0];
    const longPiece = db.settings.durations[idea.format].spreadDays >= 3;
    return slot && (slot.publishDate <= weekEnd || longPiece) ? slot.hoursThisWeek : undefined;
  };
  const added = crammed(change.add, plan.slots);
  const plannedAfter = planned + added;
  const options: OverloadOption[] = [];
  if (plannedAfter > available) {
    if (change.add.format !== 'short') {
      const short = fitting({ ...change.add, format: 'short', platforms: db.settings.templates.short.platforms }, plan.slots);
      if (short !== undefined) options.push({ id: 'smaller', title: 'Make it a short instead', consequence: `${planned + short} h planned of ${available} h.` });
    }
    const last = plan.slots[plan.slots.length - 1];
    if (last) {
      const hours = fitting(change.add, plan.slots.slice(0, -1));
      const swapped = planned - last.hoursThisWeek + (hours ?? 0);
      if (hours !== undefined) options.push({ id: 'swap', title: `Swap it for "${last.title}"`, consequence: `${swapped} h planned of ${available} h. "${last.title}" stays in your inbox.` });
    }
    options.push({ id: 'anyway', title: 'Add it anyway', consequence: `${plannedAfter} h planned of ${available} h. The week runs ${plannedAfter - available} h over.` });
  }
  return { ok: plannedAfter <= available, added, plannedAfter, available, options };
}

/**
 * The week to plan: next Monday, unless it already has less than half the weekly hours
 * free, then the Monday after. `skipped` says why, for the agent's reply.
 */
export function planWeek(db: Db, today: ISODate): { weekStart: ISODate; skipped?: { weekStart: ISODate; committed: number } } {
  const next = addDays(today, 7 - ((weekday(today) + 6) % 7));
  if (availableHours(next, db) >= db.settings.weeklyHours / 2) return { weekStart: next };
  return { weekStart: addDays(next, 7), skipped: { weekStart: next, committed: db.settings.weeklyHours - availableHours(next, db) } };
}

/**
 * Redo a slot's work days after the user changes its date or format: work goes on the
 * open days before the publish date (latest first), skipping days off and the past.
 */
export function reworkSlot(slot: Pick<PlanSlot, 'format' | 'publishDate'>, weekStart: ISODate, db: Db, today: ISODate) {
  const off = new Set(db.settings.daysOff);
  const dur = db.settings.durations[slot.format];
  const items = workItems(slot.format, dur.hours, dur.spreadDays);
  const work: PlannedWork[] = [];
  let d = addDays(slot.publishDate, -1);
  for (const item of [...items].reverse()) {
    while (off.has(d)) d = addDays(d, -1);
    if (d <= today) break;
    work.unshift({ kind: item.kind, date: d, hours: item.hours });
    d = addDays(d, -1);
  }
  const weekEnd = addDays(weekStart, 6);
  const hoursThisWeek = items.length
    ? work.filter((w) => inRange(w.date, weekStart, weekEnd)).reduce((s, w) => s + w.hours, 0)
    : inRange(slot.publishDate, weekStart, weekEnd) ? dur.hours : 0;
  return { work, hoursThisWeek };
}
