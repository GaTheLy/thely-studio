// Pure date helpers on ISO strings. UTC under the hood so there are no time zone shifts.
import type { ISODate, ISODateTime } from './types';

const toDate = (d: ISODate) => new Date(`${d}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const addDays = (d: ISODate, n: number): ISODate => {
  const x = toDate(d);
  x.setUTCDate(x.getUTCDate() + n);
  return iso(x);
};
export const daysBetween = (from: ISODate, to: ISODate) => Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000);
/** 0 = Sunday */
export const weekday = (d: ISODate) => toDate(d).getUTCDay();
/** The Monday on or before `d`. */
export const weekStartOf = (d: ISODate) => addDays(d, -((weekday(d) + 6) % 7));
export const inRange = (d: ISODate, from: ISODate, to: ISODate) => d >= from && d <= to;

export const datePart = (dt: ISODateTime): ISODate => dt.slice(0, 10);
export const timePart = (dt: ISODateTime) => dt.slice(11, 16);

/** "Fri 25", or "Sun 3 Jan" with the month. */
export const fmtDay = (d: ISODate, withMonth = false) => {
  const x = toDate(d);
  const day = `${WEEKDAYS[x.getUTCDay()]} ${x.getUTCDate()}`;
  return withMonth ? `${day} ${MONTHS[x.getUTCMonth()]}` : day;
};

/** A week in few characters, for narrow places: "14 to 20 Dec", or "28 Dec to 3 Jan" across months. */
export const fmtWeek = (from: ISODate, to: ISODate) => {
  const a = toDate(from), b = toDate(to);
  const same = a.getUTCMonth() === b.getUTCMonth();
  return `${a.getUTCDate()}${same ? '' : ` ${MONTHS[a.getUTCMonth()]}`} to ${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}`;
};

/** Mon 21 → Wed 23 as "Mon 21 to Wed 23"; a single day as "Mon 21". */
export const fmtRange = (from: ISODate, to: ISODate) => (from === to ? fmtDay(from) : `${fmtDay(from)} to ${fmtDay(to)}`);

/** "07:30" → 450 */
export const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
/** 450 → "07:30", clamped to the day. */
export const fromMinutes = (n: number) => {
  const c = Math.max(0, Math.min(23 * 60 + 59, Math.round(n)));
  return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`;
};

/** "2026-12" moved by `n` months: "2027-01". */
export const shiftMonth = (m: string, n = 1) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

/** A date as the address carries it: "2026-12-14". */
export const isDate = (s: string | null): s is ISODate => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
/** "2026-12" → "December". */
export const monthName = (m: string) => MONTH_NAMES[Number(m.slice(5, 7)) - 1] ?? '';
/** "2026-12" → "December 2026". */
export const fmtMonth = (m: string) => `${monthName(m)} ${m.slice(0, 4)}`;

/** "1 piece", "3 pieces": a count with its noun. `many` when adding "s" is wrong. */
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
