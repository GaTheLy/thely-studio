import { expect, test } from 'vitest';
import { seedDb } from '../api/mock/seed';
import { agentThreads, caretPath, chatTargets, daySchedule, ideaRows, isPhonePath, keptLabel, needsYou, nextShot, phonePath, recentCaptures, recentThreads, reminders, shootGroups, shotNumber, takeName, threadContext, threadTitle } from './phone';
import { filterIdeas } from './ideas';
import type { ChatChoice, ChatMessage, ProposalRow } from './types';

const T = '2026-12-12';

const row = (): ProposalRow => ({
  id: 'r', ideaId: 'i', ticked: true, madeBefore: 0, dayOff: false,
  publishDate: '2026-12-18', format: 'short', title: 'T', platforms: ['tiktok'], hoursThisWeek: 1, work: [], findIds: [],
});

test("a shoot's shots split into camera and screen recordings, in order; the next is the first with no takes", () => {
  const db = seedDb();
  const { camera, screen } = shootGroups(db, 'piece-shortcut');
  expect(camera.length + screen.length).toBe(9);
  expect(screen.every((s) => s.framing === 'screen')).toBe(true);
  expect(camera.map((s) => s.order)).toEqual([...camera.map((s) => s.order)].sort((a, b) => a - b));
  expect(nextShot(db, 'piece-shortcut')?.takes).toEqual([]);
});

test('a take is named so Match by name finds its shot', () => {
  expect(takeName({ order: 3, takes: [] })).toBe('SC03_T1.mov');
  expect(takeName({ order: 12, takes: [{ id: 't', clip: 'x', durationSec: 1, kept: true }] })).toBe('SC12_T2.mov');
  // A name already in the footage folder is skipped, never reused.
  expect(takeName({ order: 3, takes: [] }, ['SC03_T1.mov', 'SC03_T2.mov'])).toBe('SC03_T3.mov');
});

test('the phone shows only posts with a reminder set, and counts the ones without', () => {
  const r = reminders(seedDb(), T);
  expect(r.today).toEqual([]);
  expect(r.upcoming.map((o) => [o.pieceId, o.scheduledAt])).toEqual([['piece-subscriptions', '2026-12-15T08:30']]);
  expect(r.unset).toBeGreaterThan(0);
});

test('needs you: the seed has one slip; an open proposal comes first; a made one drops off', () => {
  const db = seedDb();
  expect(needsYou(db, T).map((n) => [n.kind, n.title])).toEqual([['slip', 'The morning routine that finally stuck']]);
  // Only the ticked rows count: those are what Approve makes.
  const choice: ChatChoice = { kind: 'proposal', weekStart: '2026-12-14', notes: [], rows: [row(), row(), { ...row(), ticked: false }] };
  db.messages['m-p'] = { id: 'm-p', thread: 'board', role: 'agent', text: 'Here is a week', changeIds: [], at: '2026-12-12T09:40', choice };
  expect(needsYou(db, T)[0]).toMatchObject({ kind: 'choice', messageId: 'm-p', title: 'Your week', text: 'Fill my week: 2 pieces to approve' });
  db.messages['m-p'] = { ...db.messages['m-p'], choice: { ...choice, rows: [row()] } } as ChatMessage;
  expect(needsYou(db, T)[0]?.text).toBe('Fill my week: 1 piece to approve');
  db.messages['m-p'] = { ...db.messages['m-p'], choice: { ...choice, resolved: 'made' } } as ChatMessage;
  expect(needsYou(db, T).some((n) => n.kind === 'choice')).toBe(false);
});

test("the day's schedule: the shoot on Monday, reminder posts only, the day's tasks done or not", () => {
  const db = seedDb();
  const task = { pieceId: 'piece-shortcut', title: 'T', due: '2026-12-14T09:00' };
  db.tasks['t-open'] = { ...task, id: 't-open', done: false };
  db.tasks['t-done'] = { ...task, id: 't-done', done: true };
  db.tasks['t-other'] = { ...task, id: 't-other', done: false, due: '2026-12-15T09:00' };
  const s = daySchedule(db, '2026-12-14');
  expect(s.items.some((i) => i.kind === 'work' && i.work === 'shoot' && i.pieceId === 'piece-shortcut')).toBe(true);
  expect(s.items.every((i) => i.kind === 'work' || i.status === 'reminder-set')).toBe(true);
  // A ticked task stays listed, ticked, so it can be unticked.
  expect(s.tasks.filter((t) => t.id.startsWith('t-')).map((t) => [t.id, t.done])).toEqual([['t-open', false], ['t-done', true]]);
  expect(s.tasks.every((t) => t.due?.startsWith('2026-12-14'))).toBe(true);
});

test('New chat: ideas matching the search, newest first, and pieces by latest publish date', () => {
  const db = seedDb();
  const base = db.ideas['idea-morning-routine'];
  if (!base) throw new Error('idea-morning-routine');
  db.ideas.x = { ...base, id: 'x', title: 'Desk lamps compared', createdAt: '2026-12-13T09:00' };
  db.ideas.y = { ...base, id: 'y', title: 'Another DESK idea', createdAt: '2026-12-13T10:00' };
  const all = chatTargets(db, '');
  expect(all.ideas).toHaveLength(Object.keys(db.ideas).length);
  expect(all.ideas[0]?.id).toBe('y');
  expect(all.pieces).toHaveLength(Object.keys(db.pieces).length);
  const dates = all.pieces.map((p) => p.targetDate ?? '');
  expect(dates).toEqual([...dates].sort().reverse());
  expect(chatTargets(db, '  desk ').ideas.map((i) => i.id).slice(0, 2)).toEqual(['y', 'x']);
  expect(chatTargets(db, 'no such thing').ideas).toEqual([]);
});

test("a caret on the phone opens the receipt in the conversation it's in, or the piece's", () => {
  const db = seedDb();
  db.messages['m-r'] = { id: 'm-r', thread: 'board', role: 'agent', text: 'Moved it', changeIds: ['ch-x'], at: '2026-12-12T09:40' };
  expect(caretPath(db, 'ch-x', 'piece-shortcut')).toBe('/m/agent/board?change=ch-x');
  expect(caretPath(db, 'ch-none', 'piece-shortcut')).toBe('/m/agent/piece%3Apiece-shortcut?change=ch-none');
});

test("the phone's routes: what is on the phone, and where a Mac link goes there", () => {
  expect([isPhonePath('/m'), isPhonePath('/m/ideas'), isPhonePath('/mac'), isPhonePath('/ideas')]).toEqual([true, true, false, false]);
  expect(phonePath('/ideas')).toBe('/m/ideas');
  expect(phonePath('/ideas/idea-x')).toBe('/m/ideas/idea-x');
  expect(phonePath('/pieces/p/publish')).toBe('/m/pieces/p?tab=publish');
  expect(phonePath('/pieces/p')).toBe('/m/pieces/p');
  expect(phonePath('/workspace/planning')).toBeUndefined();
});

test('thread titles, including for something removed', () => {
  const db = seedDb();
  expect(threadTitle(db, 'board')).toBe('Your week');
  expect(threadTitle(db, 'piece:piece-morning-routine')).toBe('The morning routine that finally stuck');
  expect(threadTitle(db, 'idea:gone')).toBe('Removed idea');
  expect(threadTitle(db, 'piece:gone')).toBe('Removed piece');
});

test('recent threads, newest first', () => {
  expect(recentThreads(seedDb()).map((r) => r.thread)).toEqual(['board']);
});

test('thread context is worded as on the Mac', () => {
  const db = seedDb();
  expect(threadContext(db, 'ideas')).toBe('your ideas and finds');
  expect(threadContext(db, 'board')).toBe('board');
  expect(threadContext(db, 'piece:piece-morning-routine')).toBe('The morning routine that finally stuck');
  expect(threadContext(db, 'idea:gone')).toBe('this idea');
});

test('agent threads: those with an open choice first, linked to it, and not again under recent', () => {
  const db = seedDb();
  expect(agentThreads(db, T)).toMatchObject({ waiting: [], recent: [{ thread: 'board' }] });
  const choice: ChatChoice = { kind: 'proposal', weekStart: '2026-12-14', notes: [], rows: [row()] };
  db.messages['m-p'] = { id: 'm-p', thread: 'ideas', role: 'agent', text: 'Here is a week', changeIds: [], at: '2026-12-12T09:40', choice };
  db.messages['m-q'] = { id: 'm-q', thread: 'ideas', role: 'user', text: 'Thanks\nmore', changeIds: [], at: '2026-12-12T09:50' };
  const t = agentThreads(db, T);
  expect(t.waiting.map((w) => [w.thread, w.messageId, w.last.id])).toEqual([['ideas', 'm-p', 'm-q']]);
  expect(t.recent.map((r) => r.thread)).toEqual(['board']);
});

test('recent captures: phone ideas only, newest first, up to the limit', () => {
  const db = seedDb();
  const base = Object.values(db.ideas)[0];
  if (!base) throw new Error('seed has no ideas');
  for (const [id, at, fromPhone] of [['a', '2026-12-10T09:00', true], ['b', '2026-12-12T09:00', true], ['c', '2026-12-11T09:00', true], ['d', '2026-12-13T09:00', false]] as const) {
    db.ideas[id] = { ...base, id, createdAt: at, fromPhone };
  }
  const seeded = Object.values(db.ideas).filter((i) => i.fromPhone && !['a', 'b', 'c'].includes(i.id)).length;
  expect(recentCaptures(db, 2).map((i) => i.id)).toEqual(['b', 'c']);
  expect(recentCaptures(db).map((i) => i.id)).not.toContain('d');
  expect(recentCaptures(db, 99)).toHaveLength(3 + seeded);
});

test("the Ideas tab: every idea in the list, newest first, with its lists' names and what it was made as", () => {
  const db = seedDb();
  const base = db.ideas['idea-morning-routine'];
  if (!base) throw new Error('idea-morning-routine');
  db.ideaLists['list-b'] = { id: 'list-b', name: 'Later', createdBy: 'user', createdAt: '2026-12-13T09:00' };
  db.ideas.n = { ...base, id: 'n', createdAt: '2026-12-13T09:00', listIds: ['list-b', 'gone'], pillarId: undefined };
  const all = ideaRows(db, 'all');
  expect(all).toHaveLength(Object.keys(db.ideas).length);
  expect(all[0]).toEqual({ idea: db.ideas.n, lists: ['Later'], made: 0 });
  expect(all.find((r) => r.idea.id === 'idea-morning-routine')?.made).toBe(1);
  expect(ideaRows(db, 'list-b').map((r) => r.idea.id)).toEqual(['n']);
  expect(filterIdeas(Object.values(db.ideas), 'list-b', 'pillar-habits')).toEqual([]);
});

test("a shot's number and kept take read as on the Mac", () => {
  const take = (kept: boolean) => ({ id: 't', clip: 'c', durationSec: 1, kept });
  expect(shotNumber({ order: 3 })).toBe('03');
  expect(keptLabel({ takes: [] })).toBe('Not filmed');
  expect(keptLabel({ takes: [take(false), take(true)] })).toBe('Take 2 of 2');
  expect(keptLabel({ takes: [take(false), take(false)] })).toBe('2 takes');
});
