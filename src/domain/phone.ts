// What the phone shows: a shoot's shots in the order you film them, post reminders, and its routes.
import { isBoardThread, isIdeasThread } from './chatSessions';
import { addDays, datePart } from './dates';
import { calendarItems, type CalendarItem } from './calendar';
import { familyOf } from './format';
import { filterIdeas, newestFirst, piecesOf } from './ideas';
import { slips } from './slips';
import type { ChatMessage, Db, ID, Idea, ISODate, ISODateTime, Output, Piece, Platform, Shot, Task } from './types';

/** The phone's pages live under /m. */
export const isPhonePath = (pathname: string) => /^\/m(\/|$)/.test(pathname);

/** Where a Mac link goes on the phone, or undefined if the phone has no such page (Workspace). */
export function phonePath(to: string): string | undefined {
  const piece = /^\/pieces\/([^/?]+)(?:\/([^/?]+))?$/.exec(to);
  if (piece) return `/m/pieces/${piece[1] ?? ''}${piece[2] ? `?tab=${piece[2]}` : ''}`;
  return /^\/(ideas|board|calendar)(\/|$)/.test(to) ? `/m${to}` : undefined;
}

/** A conversation on the phone, optionally with one receipt selected. */
export const threadPath = (thread: string, changeId?: ID) => `/m/agent/${encodeURIComponent(thread)}${changeId ? `?change=${changeId}` : ''}`;

/** Where a caret on the phone goes: its receipt, in the conversation that holds it (the piece's if none does). */
export function caretPath(db: Db, changeId: ID, pieceId: ID): string {
  const m = Object.values(db.messages).find((x) => x.changeIds.includes(changeId));
  return threadPath(m?.thread ?? `piece:${pieceId}`, changeId);
}

/** A shoot's shots in filming order, split into what the camera films and screen recordings. */
export function shootGroups(db: Db, pieceId: ID): { camera: Shot[]; screen: Shot[] } {
  const shots = Object.values(db.shots).filter((s) => s.pieceId === pieceId).sort((a, b) => a.order - b.order);
  return { camera: shots.filter((s) => s.framing !== 'screen'), screen: shots.filter((s) => s.framing === 'screen') };
}

/** A shot's number as the phone shows it: "03". */
export const shotNumber = (s: Pick<Shot, 'order'>) => String(s.order).padStart(2, '0');

/** "Take 2 of 3", the same words the Mac's shot list and Edit tab use. */
export function keptLabel(s: Pick<Shot, 'takes'>): string {
  const k = s.takes.findIndex((t) => t.kept);
  return s.takes.length === 0 ? 'Not filmed' : k >= 0 ? `Take ${k + 1} of ${s.takes.length}` : `${s.takes.length} takes`;
}

/** The shot to film next: the first with no takes yet, in filming order (camera, then screen). */
export function nextShot(db: Db, pieceId: ID): Shot | undefined {
  const { camera, screen } = shootGroups(db, pieceId);
  return [...camera, ...screen].find((s) => s.takes.length === 0);
}

/**
 * The clip name a take on the phone gets, so "Match by name" on the Mac finds its shot: SC03_T2.mov.
 * It never reuses a name already in the footage folder (`taken`), so no file is overwritten.
 */
export function takeName(shot: Pick<Shot, 'order' | 'takes'>, taken: string[] = []): string {
  const name = (n: number) => `SC${String(shot.order).padStart(2, '0')}_T${n}.mov`;
  let n = shot.takes.length + 1;
  while (taken.includes(name(n))) n++;
  return name(n);
}

/**
 * Post reminders on the phone: posts with a reminder set (rule 8), today's and the coming week's.
 * `unset` counts the week's scheduled posts with no reminder yet, which are set from the Mac.
 */
export function reminders(db: Db, today: ISODate): { today: Output[]; upcoming: Output[]; unset: number } {
  const end = addDays(today, 7);
  const soon = Object.values(db.outputs)
    .filter((o) => o.status !== 'posted' && o.scheduledAt && datePart(o.scheduledAt) >= today && datePart(o.scheduledAt) <= end)
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''));
  const set = soon.filter((o) => o.status === 'reminder-set');
  return {
    today: set.filter((o) => o.scheduledAt && datePart(o.scheduledAt) === today),
    upcoming: set.filter((o) => o.scheduledAt && datePart(o.scheduledAt) > today),
    unset: soon.length - set.length,
  };
}

/** Where "Open …" on a reminder goes: the app the post is made in. Reels post from Instagram, Shorts from YouTube. */
export const POST_APP: Record<Platform, { name: string; url: string }> = {
  youtube: { name: 'YouTube', url: 'https://studio.youtube.com' },
  shorts: { name: 'YouTube', url: 'https://studio.youtube.com' },
  tiktok: { name: 'TikTok', url: 'https://www.tiktok.com/upload' },
  reels: { name: 'Instagram', url: 'https://www.instagram.com' },
  instagram: { name: 'Instagram', url: 'https://www.instagram.com' },
  linkedin: { name: 'LinkedIn', url: 'https://www.linkedin.com' },
  medium: { name: 'Medium', url: 'https://medium.com/new-story' },
};

/** The video file a post goes out with, if it's been exported: the vertical cut for vertical platforms, the master for YouTube. */
export function postVideo(piece: Piece, platform: Platform): string | undefined {
  if (familyOf(piece.format) !== 'video') return undefined;
  const slot = platform === 'youtube' ? 'master' : 'vertical';
  return piece.exports?.[slot]?.name ?? (piece.format === 'short' ? piece.exports?.cut?.name : undefined);
}

export type NeedsYou =
  | { kind: 'choice'; messageId: ID; thread: string; title: string; text: string; at: ISODateTime }
  | { kind: 'slip'; slipId: ID; pieceId: ID; title: string; text: string };

/** What a thread is called on the phone. */
export function threadTitle(db: Db, thread: string): string {
  if (isBoardThread(thread)) return 'Your week';
  if (isIdeasThread(thread)) return 'Your ideas';
  if (thread.startsWith('idea:')) return db.ideas[thread.slice(5)]?.title ?? 'Removed idea';
  if (thread.startsWith('piece:')) return db.pieces[thread.slice(6)]?.title ?? 'Removed piece';
  return thread;
}

const toApprove = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'} to approve`;

/** Open agent choices (newest first), then slips. Resolved choices drop off. */
export function needsYou(db: Db, today: ISODate): NeedsYou[] {
  const choices = Object.values(db.messages)
    .filter((m) => m.choice && !m.choice.resolved)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((m): NeedsYou => ({
      kind: 'choice', messageId: m.id, thread: m.thread, title: threadTitle(db, m.thread), at: m.at,
      text: m.choice?.kind === 'proposal' ? `Fill my week: ${toApprove(m.choice.rows.filter((r) => r.ticked).length)}` : 'Too much for that week: pick what to do',
    }));
  const slipped = slips(db, today).map((s): NeedsYou => ({ kind: 'slip', slipId: s.id, pieceId: s.pieceId, title: db.pieces[s.pieceId]?.title ?? 'Removed piece', text: s.title }));
  return [...choices, ...slipped];
}

/** One day on the phone: work, posts with a reminder, and the day's tasks (done ones too, so a tick can be taken back). */
export function daySchedule(db: Db, day: ISODate): { items: Exclude<CalendarItem, { kind: 'day-off' }>[]; tasks: Task[]; dayOff: boolean } {
  const items = calendarItems({ from: day, to: day }, db).filter(
    (i): i is Exclude<CalendarItem, { kind: 'day-off' }> => i.kind === 'work' || (i.kind === 'post' && i.status === 'reminder-set'),
  );
  const tasks = Object.values(db.tasks).filter((t) => t.due && datePart(t.due) === day);
  return { items, tasks, dayOff: db.settings.daysOff.includes(day) };
}

/** Threads by their latest message, newest first. */
// ponytail: scripts carry no edit time, so this lists threads only; add pieces when scripts get an updatedAt.
export function recentThreads(db: Db, limit = 3): { thread: string; title: string; last: ChatMessage }[] {
  const last = new Map<string, ChatMessage>();
  for (const m of Object.values(db.messages)) {
    const cur = last.get(m.thread);
    if (!cur || m.at > cur.at) last.set(m.thread, m);
  }
  return [...last.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit).map((m) => ({ thread: m.thread, title: threadTitle(db, m.thread), last: m }));
}

/** New chat's choices: ideas whose title matches `query`, newest first, and every piece. */
export function chatTargets(db: Db, query: string): { ideas: Idea[]; pieces: Piece[] } {
  const q = query.trim().toLowerCase();
  return {
    ideas: newestFirst(Object.values(db.ideas).filter((i) => i.title.toLowerCase().includes(q))),
    // ponytail: pieces carry no created time, so the latest publish date stands in for newest; add createdAt to Piece if that's wrong.
    pieces: Object.values(db.pieces).sort((a, b) => (b.targetDate ?? '').localeCompare(a.targetDate ?? '')),
  };
}

/** Ideas captured on the phone, newest first. */
export const recentCaptures = (db: Db, limit = 6): Idea[] =>
  newestFirst(Object.values(db.ideas).filter((i) => i.fromPhone)).slice(0, limit);

/** The phone's Ideas tab: every idea in the list ('all' for all of them), newest first, with its lists' names and how many pieces it was made as. */
export const ideaRows = (db: Db, list: string): { idea: Idea; lists: string[]; made: number }[] =>
  newestFirst(filterIdeas(Object.values(db.ideas), list)).map((idea) => ({
    idea,
    lists: idea.listIds.flatMap((id) => db.ideaLists[id]?.name ?? []),
    made: piecesOf(db, idea).length,
  }));

/** What the agent is looking at in a thread, worded as the Mac's panel words it ("Context: …"). */
export function threadContext(db: Db | undefined, thread: string): string {
  if (isIdeasThread(thread)) return 'your ideas and finds';
  if (thread.startsWith('idea:')) return db?.ideas[thread.slice(5)]?.title ?? 'this idea';
  if (thread.startsWith('piece:')) return db?.pieces[thread.slice(6)]?.title ?? 'this piece';
  return 'board';
}

/** The Agent tab: threads with an open choice (with that choice's message, newest), then the rest by latest message. */
export function agentThreads(db: Db, today: ISODate, limit = 20) {
  const open = new Map<string, ID>();
  for (const n of needsYou(db, today)) if (n.kind === 'choice' && !open.has(n.thread)) open.set(n.thread, n.messageId);
  const all = recentThreads(db, Infinity);
  return {
    waiting: all.flatMap((t) => { const messageId = open.get(t.thread); return messageId ? [{ ...t, messageId }] : []; }),
    recent: all.filter((t) => !open.has(t.thread)).slice(0, limit),
  };
}
