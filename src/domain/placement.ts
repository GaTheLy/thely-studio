import { availableHours, committedHours } from './capacity';
import { addDays, fmtDay, inRange, weekStartOf } from './dates';
import { planWeek, proposePlan, reworkSlot } from './planner';
import type { Db, ISODate, PlacementOption, PlanIdea, PlanSlot } from './types';

type Slot = Omit<PlanSlot, 'id'>;

/** A slot placed in a particular week, with a flag for a day the creator has off. */
export interface Placement extends Slot {
  weekStart: ISODate;
  dayOff: boolean;
}

const inWeek = (s: Slot, weekStart: ISODate) => {
  const end = addDays(weekStart, 6);
  return inRange(s.publishDate, weekStart, end) || s.work.some((w) => inRange(w.date, weekStart, end));
};

const placed = (slot: Slot, weekStart: ISODate, db: Db): Placement => ({ ...slot, weekStart, dayOff: db.settings.daysOff.includes(slot.publishDate) });

/**
 * The first date a piece fits: tries the coming weeks in order and takes the first where
 * all its working hours and its post land in the week (long pieces may post after it).
 * If no week works, places it in the planner's usual week regardless of capacity.
 */
export function placePiece(req: PlanIdea, db: Db, today: ISODate, taken: Slot[] = []): Placement {
  const long = db.settings.durations[req.format].spreadDays >= 3;
  let weekStart = weekStartOf(addDays(today, 1));
  for (let i = 0; i < 8; i++, weekStart = addDays(weekStart, 7)) {
    const end = addDays(weekStart, 6);
    const slot = proposePlan({ weekStart, ideas: [req], taken: taken.filter((t) => inWeek(t, weekStart)) }, db, today).slots[0];
    if (!slot) continue;
    const workFits = slot.work.every((w) => w.hours <= 0 || inRange(w.date, weekStart, end));
    if (workFits && (long || inRange(slot.publishDate, weekStart, end))) return placed(slot, weekStart, db);
  }
  const fallback = planWeek(db, today).weekStart;
  const slot = proposePlan({ weekStart: fallback, ideas: [req], taken: taken.filter((t) => inWeek(t, fallback)), ignoreCapacity: true }, db, today).slots[0];
  if (!slot) throw new Error('proposePlan returned no slot with ignoreCapacity');
  return placed(slot, fallback, db);
}

/** A date picked by hand: redo the work days before it. Days off and full weeks are allowed here; checkPlacement flags them. */
export function placeAt(req: PlanIdea, publishDate: ISODate, db: Db, today: ISODate): Placement {
  const weekStart = weekStartOf(publishDate);
  const { work, hoursThisWeek } = reworkSlot({ format: req.format, publishDate }, weekStart, db, today);
  const { ideaId } = req;
  return placed({ publishDate, format: req.format, title: req.title, platforms: req.platforms, hoursThisWeek, work, findIds: req.findIds, extraOutputs: req.extraOutputs, ...(ideaId ? { ideaId } : {}) }, weekStart, db);
}

/** Does the week hold this placement? If not, the choices: the next date that fits, a short, or going ahead. */
export function checkPlacement(p: Placement, req: PlanIdea, db: Db, today: ISODate, taken: Slot[] = []) {
  const others = taken.filter((t) => inWeek(t, p.weekStart)).reduce((s, t) => s + t.hoursThisWeek, 0);
  const available = availableHours(p.weekStart, db);
  const planned = others + p.hoursThisWeek;
  const options: PlacementOption[] = [];
  // The week's whole load against the weekly hours: "hours left" can be negative when a week is already full.
  const consequence = (hours: number, week: ISODate) => `${committedHours(week, db) + hours} h of your ${db.settings.weeklyHours} h that week.`;
  if (planned > available) {
    const next = placePiece(req, db, today, taken);
    options.push({ id: 'date', title: `Use ${fmtDay(next.publishDate)}`, consequence: consequence(taken.filter((t) => inWeek(t, next.weekStart)).reduce((s, t) => s + t.hoursThisWeek, 0) + next.hoursThisWeek, next.weekStart), placement: next });
    if (req.format !== 'short') {
      const short = placeAt({ ...req, format: 'short', platforms: db.settings.templates.short.platforms }, p.publishDate, db, today);
      const hours = others + short.hoursThisWeek;
      if (hours <= available) options.push({ id: 'smaller', title: 'Make it a short instead', consequence: consequence(hours, p.weekStart), placement: short });
    }
    options.push({ id: 'anyway', title: 'Make it anyway', consequence: consequence(planned, p.weekStart), placement: p });
  }
  // `load`: the week's whole load with this (work already there, the others, this one), for "14 h of your 12 h".
  return { ok: planned <= available, planned, available, load: committedHours(p.weekStart, db) + planned, options };
}
