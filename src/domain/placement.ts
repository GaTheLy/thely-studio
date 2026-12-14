import { committedHours } from './capacity';
import { addDays, fmtDay, inRange, weekStartOf } from './dates';
import { planWeek, proposePlan, reworkSlot, workItems } from './planner';
import type { Db, ISODate, PlacementOption, PlanIdea, PlanSlot, WeekLoad } from './types';

type Slot = Omit<PlanSlot, 'id'>;
type Dated = Pick<Slot, 'format' | 'publishDate' | 'work'>;

/** A slot placed in a particular week, with a flag for a day the creator has off. `tooSoon`: some of its work had no day left before the date. */
export interface Placement extends Slot {
  weekStart: ISODate;
  dayOff: boolean;
  tooSoon?: boolean;
}

const inWeek = (s: Slot, weekStart: ISODate) => {
  const end = addDays(weekStart, 6);
  return inRange(s.publishDate, weekStart, end) || s.work.some((w) => inRange(w.date, weekStart, end));
};

const placed = (slot: Slot, weekStart: ISODate, db: Db): Placement => ({ ...slot, weekStart, dayOff: db.settings.daysOff.includes(slot.publishDate) });

/** The hours a slot puts in each week: its work by date; an article or carousel (no work days) by its publish date. */
export function hoursByWeek(slot: Dated, db: Db): Map<ISODate, number> {
  const dur = db.settings.durations[slot.format];
  const days = workItems(slot.format, dur.hours, dur.spreadDays).length > 0 ? slot.work : [{ date: slot.publishDate, hours: dur.hours }];
  const byWeek = new Map<ISODate, number>();
  for (const { date, hours } of days) if (hours > 0) byWeek.set(weekStartOf(date), (byWeek.get(weekStartOf(date)) ?? 0) + hours);
  return byWeek;
}

/** Each week the slots put hours in, earliest first, with its whole load: the work already there plus theirs. */
export function weekLoads(slots: Dated[], db: Db): WeekLoad[] {
  const hours = new Map<ISODate, number>();
  for (const s of slots) for (const [w, h] of hoursByWeek(s, db)) hours.set(w, (hours.get(w) ?? 0) + h);
  return [...hours].sort(([a], [b]) => a.localeCompare(b)).map(([weekStart, h]) => ({ weekStart, load: committedHours(weekStart, db) + h, weekly: db.settings.weeklyHours }));
}

/** The weeks `p` puts hours in, each with its whole load: work already there, the slots taken, and `p`. */
const loadsOf = (p: Dated, taken: Dated[], db: Db) => {
  const mine = hoursByWeek(p, db);
  return weekLoads([...taken, p], db).filter((w) => mine.has(w.weekStart));
};
const fits = (weeks: WeekLoad[]) => weeks.every((w) => w.load <= w.weekly);

/** "26 h of your 17 h that week.", or each week's load when it touches more than one. */
function consequence(weeks: WeekLoad[], weekly: number) {
  const [one] = weeks;
  if (!one) return 'No working hours before it.';
  if (weeks.length === 1) return `${one.load} h of your ${weekly} h that week.`;
  return `${weeks.map((w) => `${w.load} h in the week of ${fmtDay(w.weekStart, true)}`).join(' and ')}, of your ${weekly} h.`;
}

/**
 * The first date a piece fits: tries the coming weeks in order and takes the first where
 * all its working hours and its post land in the week (long pieces may post after it).
 * Slots already taken count by their own work dates. If no week works, places it in the
 * planner's usual week regardless of capacity.
 */
export function placePiece(req: PlanIdea, db: Db, today: ISODate, taken: Slot[] = []): Placement {
  const long = db.settings.durations[req.format].spreadDays >= 3;
  const takenIn = (weekStart: ISODate) => taken.filter((t) => inWeek(t, weekStart)).map((t) => ({ ...t, hoursThisWeek: hoursByWeek(t, db).get(weekStart) ?? 0 }));
  let weekStart = weekStartOf(addDays(today, 1));
  for (let i = 0; i < 8; i++, weekStart = addDays(weekStart, 7)) {
    const end = addDays(weekStart, 6);
    const slot = proposePlan({ weekStart, ideas: [req], taken: takenIn(weekStart) }, db, today).slots[0];
    if (!slot) continue;
    const workFits = slot.work.every((w) => w.hours <= 0 || inRange(w.date, weekStart, end));
    if (workFits && (long || inRange(slot.publishDate, weekStart, end))) return placed(slot, weekStart, db);
  }
  const fallback = planWeek(db, today).weekStart;
  const slot = proposePlan({ weekStart: fallback, ideas: [req], taken: takenIn(fallback), ignoreCapacity: true }, db, today).slots[0];
  if (!slot) throw new Error('proposePlan returned no slot with ignoreCapacity');
  return placed(slot, fallback, db);
}

/** A date picked by hand: redo the work days before it. Days off, full weeks and dates too soon are allowed here; checkPlacement flags them. */
export function placeAt(req: PlanIdea, publishDate: ISODate, db: Db, today: ISODate): Placement {
  const weekStart = weekStartOf(publishDate);
  const { work, hoursThisWeek, tooSoon } = reworkSlot({ format: req.format, publishDate }, weekStart, db, today);
  const { ideaId } = req;
  return { ...placed({ publishDate, format: req.format, title: req.title, platforms: req.platforms, hoursThisWeek, work, findIds: req.findIds, extraOutputs: req.extraOutputs, ...(ideaId ? { ideaId } : {}) }, weekStart, db), ...(tooSoon ? { tooSoon } : {}) };
}

/**
 * Does every week the placement touches hold it, and is there time for its work before the date?
 * `weeks`: each week it puts hours in, with that week's whole load ("27 h of your 17 h").
 * `noTime`: why the work doesn't fit before the date. If it isn't ok, the choices: the next
 * date that fits, a short instead (when that fits), or going ahead.
 */
export function checkPlacement(p: Placement, req: PlanIdea, db: Db, today: ISODate, taken: Slot[] = []) {
  const weekly = db.settings.weeklyHours;
  const weeks = loadsOf(p, taken, db);
  const dur = db.settings.durations[p.format];
  const work = [...new Set(workItems(p.format, dur.hours, dur.spreadDays).filter((w) => w.hours > 0).map((w) => w.kind))].join(' and ');
  const noTime = p.tooSoon ? `There isn't time to ${work} before ${fmtDay(p.publishDate)}.` : undefined;
  const ok = fits(weeks) && !noTime;
  const options: PlacementOption[] = [];
  if (!ok) {
    const next = placePiece(req, db, today, taken);
    options.push({ id: 'date', title: `Use ${fmtDay(next.publishDate)}`, consequence: consequence(loadsOf(next, taken, db), weekly), placement: next });
    if (req.format !== 'short') {
      const short = placeAt({ ...req, format: 'short', platforms: db.settings.templates.short.platforms }, p.publishDate, db, today);
      const shortWeeks = loadsOf(short, taken, db);
      if (fits(shortWeeks) && !short.tooSoon) options.push({ id: 'smaller', title: 'Make it a short video instead', consequence: consequence(shortWeeks, weekly), placement: short });
    }
    options.push({ id: 'anyway', title: 'Make it anyway', consequence: consequence(weeks, weekly), placement: p });
  }
  return { ok, weeks, noTime, options };
}
