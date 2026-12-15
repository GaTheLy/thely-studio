import { describe, expect, test } from 'vitest';
import { WEEK_IDEAS } from '../api/mock/planIdeas';
import { emptyDb, seedDb } from '../api/mock/seed';
import { boardColumns, canMarkPosted, canMoveStage, defaultTab, nextStage, openTabs, outputsLabel, pieceTabs, stageFlow } from './board';
import { calendarItems } from './calendar';
import { availableHours, committedHours } from './capacity';
import { insights } from './insights';
import { linkOrderProblems } from './links';
import { proposePlan } from './planner';
import { estimateTimes } from './script';
import { slips } from './slips';
import type { ScriptBlock } from './types';

const TODAY = '2026-12-12';
const db = seedDb();
const outputs = Object.values(db.outputs);
const pieces = Object.values(db.pieces);

describe('planner', () => {
  const plan = proposePlan({ weekStart: '2026-12-21', ideas: WEEK_IDEAS }, db, TODAY);
  const long = plan.slots.find((s) => s.format === 'long-video');

  test('uses 11 of the 12 h left after the note-takers video', () => {
    expect(committedHours('2026-12-21', db)).toBe(5);
    expect(plan.available).toBe(12);
    expect(plan.planned).toBe(11);
    expect(plan.slots).toHaveLength(4);
    expect(plan.slots.reduce((n, s) => n + s.platforms.length + (s.extraOutputs?.length ?? 0), 0)).toBe(7);
  });

  test('keeps Christmas and New Year days off free', () => {
    const dates = plan.slots.flatMap((s) => [s.publishDate, ...s.work.map((w) => w.date)]);
    for (const off of db.settings.daysOff) expect(dates).not.toContain(off);
    expect(plan.notes).toContain("Fri 25 kept free, it's a day off.");
    expect(plan.notes.some((n) => n.startsWith('Tue 22 already has') && n.endsWith('5 h left.'))).toBe(true);
  });

  test('pushes the long video to 3 Jan: shoot Sat 26, edit 28 to 30, not 31', () => {
    expect(long?.publishDate).toBe('2027-01-03');
    expect(long?.work.find((w) => w.kind === 'shoot')?.date).toBe('2026-12-26');
    expect(long?.work.filter((w) => w.kind === 'edit').map((w) => w.date)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30']);
    expect(long?.work.reduce((s, w) => s + w.hours, 0)).toBe(12);
    expect(plan.notes.some((n) => n.includes('goes out Sun 3 Jan') && n.includes('Thu 31 and Fri 1 are days off'))).toBe(true);
  });

  test('the week before is already full', () => {
    expect(availableHours('2026-12-14', db)).toBeLessThan(0);
  });
});

test('link order: the teaser goes out before the video, and its task handles it', () => {
  expect(linkOrderProblems(outputs, Object.values(db.tasks))).toEqual([]);
  const [p] = linkOrderProblems(outputs);
  expect(p?.outputId).toBe('out-mr-teaser');
  expect(p?.reword).toBe('out Friday at 19:00');
  expect(p?.task.due).toBe('2026-12-18T19:00');
});

test('estimated times continue from pinned ones', () => {
  const blk = (id: string, audio: string, pinned?: string): ScriptBlock => ({ id, audio, author: 'user', userEdited: true, time: pinned ? { value: pinned, pinned: true } : undefined });
  const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
  const out = estimateTimes([blk('a', words(13), '00:00'), { id: 'h', section: 'Intro', audio: '', author: 'user', userEdited: true }, blk('b', words(26)), blk('c', words(5), '00:30'), blk('d', words(1))], 2.6);
  expect(out.map((b) => b.time?.value)).toEqual(['00:00', undefined, '00:05', '00:30', '00:31']);
  expect(out.map((b) => b.time?.pinned)).toEqual([true, undefined, false, true, false]);
});

test('slips: the B-roll missed on Fri 11, with three options', () => {
  expect(slips(db, '2026-12-11')).toEqual([]);
  const [s] = slips(db, TODAY);
  expect(s?.title).toBe('Film the 2 missing B-roll shots');
  expect(s?.options.map((o) => o.title)).toEqual(['Film Sun 13 at 07:00', 'Use stock footage', 'Move the video to Sun 20']);
  expect(s?.options[0]?.consequence).toBe('Export still makes Thu 17.');
});

test('insights need 5 outputs with numbers, and name their basis', () => {
  expect(insights(emptyDb(), TODAY)).toEqual([]);
  expect(insights(db, TODAY).map((i) => [i.title, i.basis])).toEqual([
    ['Desk posts get 3x the saves', '5 desk posts, 9 others'],
    ['Reels get the saves, TikTok gets the views', '4 vertical videos'],
    ['LinkedIn before 9:00 gets twice the comments', '6 posts before 9:00, 5 after'],
  ]);
  const few = seedDb();
  few.results = Object.fromEntries(Object.entries(few.results).slice(0, 4));
  expect(insights(few, TODAY)).toEqual([]);
});

test('calendar: one item per output, work blocks, days off', () => {
  const items = calendarItems({ from: '2026-12-14', to: '2026-12-20' }, db);
  const mr = items.filter((i) => i.kind === 'post' && i.pieceId === 'piece-morning-routine');
  expect(mr).toHaveLength(5);
  expect(items.some((i) => i.kind === 'work' && i.work === 'export-due' && i.date === '2026-12-17')).toBe(true);
  expect(calendarItems({ from: '2026-12-24', to: '2026-12-26' }, db).filter((i) => i.kind === 'day-off').map((i) => i.date)).toEqual(['2026-12-25']);
});

test('board: 11 pieces, older published ones drop off', () => {
  const cols = boardColumns(pieces, outputs, TODAY);
  expect(Object.values(cols).flat()).toHaveLength(11);
  expect(cols.published.map((p) => p.id)).toEqual(['piece-desk-tour', 'piece-phone-grey']);
});

test('labels and tabs', () => {
  const of = (id: string) => outputs.filter((o) => o.pieceId === id);
  expect(outputsLabel(of('piece-morning-routine'))).toBe('YouTube, plus a vertical cut and a LinkedIn teaser');
  expect(outputsLabel(of('piece-three-tab'))).toBe('TikTok, Reels and Shorts');
  expect(outputsLabel(of('piece-year-daily'))).toBe('LinkedIn, plus a Medium cross-post');
  const p = (id: string) => {
    const x = db.pieces[id];
    if (!x) throw new Error(id);
    return x;
  };
  expect(pieceTabs(p('piece-morning-routine'))).toEqual(['research', 'script', 'shots', 'edit', 'publish', 'results']);
  expect(pieceTabs(p('piece-year-daily'))).toEqual(['research', 'draft', 'publish', 'results']);
  expect(pieceTabs(p('piece-desk-tour'))).toEqual(['research', 'photos', 'publish', 'results']);
  expect(defaultTab(p('piece-morning-routine'))).toBe('edit');
  expect(defaultTab(p('piece-shortcut'))).toBe('shots');
  expect(defaultTab(p('piece-three-tab'))).toBe('research');
});

test('stages flow like a waterfall, and all applicable tabs are open from queued (packaging-first)', () => {
  const p = (id: string) => {
    const x = db.pieces[id];
    if (!x) throw new Error(id);
    return x;
  };
  expect(stageFlow(p('piece-morning-routine'))).toEqual(['queued', 'writing', 'production', 'editing', 'scheduled', 'published']);
  expect(stageFlow(p('piece-year-daily'))).toEqual(['queued', 'writing', 'scheduled', 'published']);
  expect(stageFlow(p('piece-desk-setup'))).toEqual(['queued', 'production', 'scheduled', 'published']);
  const queued = p('piece-three-tab');
  expect(openTabs(queued)).toEqual(pieceTabs(queued).filter((t) => t !== 'results'));
  expect(canMarkPosted(queued)).toBe(false);
  expect(canMoveStage(queued, 'writing')).toBe(true);
  expect(canMoveStage(queued, 'production')).toBe(false);
  const editing = p('piece-morning-routine');
  expect(openTabs(editing)).toEqual(pieceTabs(editing).filter((t) => t !== 'results'));
  expect(canMarkPosted(editing)).toBe(true);
  expect(openTabs({ ...editing, stage: 'published' })).toEqual(pieceTabs(editing));
  expect(canMoveStage(editing, 'queued')).toBe(true);
  expect(canMoveStage(editing, 'published')).toBe(false);
  expect(nextStage(p('piece-year-daily'))).toBe('scheduled');
});

test('a rewrite reads as one sentence with struck and added words', async () => {
  const { wordDiff, scriptRows } = await import('./script');
  expect(wordDiff('The first one was honestly pretty disappointing.', 'The first one was disappointing.')).toEqual([
    { kind: 'same', text: 'The first one was ' },
    { kind: 'del', text: 'honestly pretty ' },
    { kind: 'same', text: 'disappointing.' },
  ]);
  expect(wordDiff('Here is what I found out about each one of them.', 'Only one of them is still on my laptop.').map((d) => d.kind)).toEqual(['del', 'same', 'ins']);
  const rows = scriptRows(db.scripts['piece-note-takers']?.blocks ?? []);
  expect(rows.filter((r) => r.kind === 'rewrite')).toHaveLength(4);
  expect(rows.filter((r) => r.kind === 'cut')).toHaveLength(2);
});

test('card meta lines', async () => {
  const { cardMeta } = await import('./board');
  const m = (id: string) => {
    const p = db.pieces[id];
    if (!p) throw new Error(id);
    return cardMeta(p, db);
  };
  expect(m('piece-morning-routine')).toBe('2 shots missing · export Thu 17');
  expect(m('piece-note-takers')).toBe('Scripting · v3 · 6 edits to review');
  expect(m('piece-year-daily')).toBe('Drafting · 1,240 words');
  expect(m('piece-notion-obsidian')).toBe('Outline · 4 sections');
  expect(m('piece-shortcut')).toBe('Shoot Mon 14 · 2 of 9 shots filmed');
  expect(m('piece-desk-setup')).toBe('Shot list · 12 shots');
  expect(m('piece-subscriptions')).toBe('Tue 15 · 08:30 · reminder set');
  expect(m('piece-batch-filming')).toBe('Target Wed 16');
});

test('carets mark what the agent changed today, until undone', async () => {
  const { changedToday } = await import('./changes');
  const marks = changedToday(db, TODAY);
  expect(marks.get('piece-morning-routine')).toBe('ch-mr-teaser-draft');
  expect(marks.get('out-mr-youtube')).toBe('ch-mr-reschedule');
  expect(marks.has('piece-shortcut')).toBe(false);
});

test('moving the main post moves the target date too', async () => {
  const { outputMoveEffects } = await import('./moves');
  expect(outputMoveEffects(db, 'out-mr-youtube', '2026-12-19T19:00').piecePatch).toEqual({ targetDate: '2026-12-19' });
  expect(outputMoveEffects(db, 'out-mr-teaser', '2026-12-16T08:30').piecePatch).toBeUndefined();
});

test('overlapping items sit side by side; separate ones keep the full width', async () => {
  const { overlapColumns } = await import('./calendar');
  const { toMinutes, fromMinutes } = await import('./dates');
  const cols = overlapColumns([
    { id: 'tiktok', start: 720, end: 750 },
    { id: 'reels', start: 720, end: 750 },
    { id: 'shorts', start: 1080, end: 1110 },
    { id: 'shoot', start: 700, end: 790 },
  ]);
  expect(cols.get('shoot')).toEqual({ col: 0, cols: 3 });
  expect(cols.get('tiktok')).toEqual({ col: 1, cols: 3 });
  expect(cols.get('reels')).toEqual({ col: 2, cols: 3 });
  expect(cols.get('shorts')).toEqual({ col: 0, cols: 1 });
  expect(toMinutes('07:30')).toBe(450);
  expect(fromMinutes(-10)).toBe('00:00');
  expect(fromMinutes(1110)).toBe('18:30');
});

describe('planning helpers', () => {
  test('planWeek skips a week that is already full', async () => {
    const { planWeek } = await import('./planner');
    expect(planWeek(db, TODAY)).toEqual({ weekStart: '2026-12-21', skipped: { weekStart: '2026-12-14', committed: 24 } });
  });

  test('placing next to what is already there counts it, and "make it anyway" ignores capacity', () => {
    const plan = proposePlan({ weekStart: '2026-12-21', ideas: WEEK_IDEAS }, db, TODAY);
    const extra = { title: 'Desk tour 2', format: 'article' as const, platforms: ['linkedin' as const], findIds: [] };
    const refused = proposePlan({ weekStart: '2026-12-21', ideas: [extra], taken: plan.slots }, db, TODAY);
    expect(refused.slots).toHaveLength(0);
    expect(refused.notes[0]).toContain('would take the week past 12 h');
    const forced = proposePlan({ weekStart: '2026-12-21', ideas: [extra], taken: plan.slots, ignoreCapacity: true }, db, TODAY);
    expect(forced.planned).toBe(13);
    const used = new Set(plan.slots.map((s) => s.publishDate));
    expect(used.has(forced.slots[0]?.publishDate ?? '')).toBe(false);
  });

  test('reworkSlot puts work before the new date and skips days off', async () => {
    const { reworkSlot } = await import('./planner');
    const r = reworkSlot({ format: 'long-video', publishDate: '2027-01-03' }, '2026-12-21', db, TODAY);
    expect(r.work.map((w) => [w.kind, w.date])).toEqual([
      ['shoot', '2026-12-27'], ['edit', '2026-12-28'], ['edit', '2026-12-29'], ['edit', '2026-12-30'], ['export-due', '2027-01-02'],
    ]);
    expect(r.hoursThisWeek).toBe(4);
    expect(reworkSlot({ format: 'article', publishDate: '2026-12-23' }, '2026-12-21', db, TODAY)).toEqual({ work: [], hoursThisWeek: 2, tooSoon: false });
  });
});

describe('ideas', () => {
  test('what is still open before you make it becomes prep tasks before the post; formats go only where they can', async () => {
    const { emptyBrief, prepTasks, FORMAT_PLATFORMS } = await import('./ideas');
    const brief = emptyBrief();
    brief.prep = [{ id: 'p1', text: 'Shoot the desk at golden hour', done: false }, { id: 'p2', text: 'Read the Wirecutter guide', note: 'prices', done: true }];
    const idea = { id: 'i1', title: 'Desk', notes: '', listIds: [], findIds: [], brief, createdBy: 'agent' as const, createdAt: '2026-12-12T07:00' };
    expect(prepTasks(idea, '2026-12-24')).toEqual([{ title: 'Shoot the desk at golden hour', due: '2026-12-22T09:00' }]);
    expect(FORMAT_PLATFORMS.short).not.toContain('medium');
    expect(FORMAT_PLATFORMS.article).toEqual(['linkedin', 'medium']);
  });

  test('what an idea became comes from its pieces; the rest are still to make, newest reason first', async () => {
    const { defaultPlatforms, isMade, piecesOf, toMake } = await import('./ideas');
    const made = db.ideas['idea-morning-routine'];
    if (!made) throw new Error('idea-morning-routine');
    expect(piecesOf(db, made).map((p) => p.id)).toEqual(['piece-morning-routine']);
    expect(isMade(db, made)).toBe(true);
    expect(toMake(db).map((i) => i.id)).toEqual(['idea-four-day', 'idea-calendar-article', 'idea-desk-300', 'idea-calendar-video', 'idea-monitor-arm', 'idea-phone-room']);
    expect(defaultPlatforms(db, 'short')).toEqual(['tiktok', 'reels', 'shorts']);
    const odd = { ...db, settings: { ...db.settings, templates: { ...db.settings.templates, article: { ...db.settings.templates.article, platforms: ['youtube' as const] } } } };
    expect(defaultPlatforms(odd, 'article')).toEqual(['linkedin']);
  });
});

test("a long piece's work that spills into the next week never takes that week past its hours", () => {
  const db = seedDb();
  const slot = (publishDate: string, work: { kind: 'edit'; date: string; hours: number }[]) => ({ publishDate, format: 'short' as const, title: 'Other', platforms: [], hoursThisWeek: 0, work, findIds: [] });
  // Two busy days in the plan week push the video's edits into the week of 28 Dec, which already has 16 h of 17.
  const taken = [slot('2026-12-23', [{ kind: 'edit', date: '2026-12-22', hours: 1 }, { kind: 'edit', date: '2026-12-23', hours: 1 }]), slot('2026-12-30', [{ kind: 'edit', date: '2026-12-29', hours: 16 }])];
  const p = proposePlan({ weekStart: '2026-12-21', ideas: [{ title: 'Cal', format: 'long-video', platforms: ['youtube'], findIds: [] }], taken }, db, '2026-12-12');
  const inWeekAfter = (p.slots[0]?.work ?? []).filter((w) => w.date >= '2026-12-28' && w.date <= '2027-01-03').reduce((h, w) => h + w.hours, 0);
  expect(16 + inWeekAfter).toBeLessThanOrEqual(availableHours('2026-12-28', db));
});
