import { describe, expect, test } from 'vitest';
import { WEEK_IDEAS } from '../api/mock/planIdeas';
import { emptyDb, seedDb } from '../api/mock/seed';
import { boardColumns, outputsLabel, pieceTabs, defaultTab } from './board';
import { calendarItems } from './calendar';
import { availableHours, committedHours } from './capacity';
import { insights } from './insights';
import { linkOrderProblems } from './links';
import { checkOverload, proposePlan } from './planner';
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

  test('checkOverload refuses to apply and offers choices', () => {
    const r = checkOverload({ weekStart: '2026-12-21', slots: plan.slots.map((s, i) => ({ ...s, id: `s${i}` })) }, { add: { title: 'Desk tour 2', format: 'article', platforms: ['linkedin'], findIds: [] } }, db);
    expect(r.ok).toBe(false);
    expect(r.plannedAfter).toBe(13);
    expect(r.options.map((o) => o.id)).toContain('anyway');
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

test('slips: the missed B-roll on Mon 14, with three options', () => {
  expect(slips(db, TODAY)).toEqual([]);
  const [s] = slips(db, '2026-12-14');
  expect(s?.title).toBe('Film the 2 missing B-roll shots');
  expect(s?.options.map((o) => o.title)).toEqual(['Film Tue 15 at 07:00', 'Use stock footage', 'Move the video to Sun 20']);
  expect(s?.options[0]?.consequence).toBe('Export still makes Thu 17.');
});

test('insights need 5 outputs with numbers, and name their basis', () => {
  expect(insights(emptyDb(), TODAY)).toEqual([]);
  expect(insights(db, TODAY).map((i) => [i.title, i.basis])).toEqual([
    ['Desk posts get 3x the saves', '5 desk posts, 9 others'],
    ['Reels gets the saves, TikTok gets the views', '4 vertical videos'],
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
  expect(pieceTabs(p('piece-morning-routine'))).toEqual(['script', 'shots', 'edit', 'publish', 'research']);
  expect(pieceTabs(p('piece-year-daily'))).toEqual(['draft', 'publish', 'research']);
  expect(pieceTabs(p('piece-desk-tour'))).toEqual(['publish', 'research', 'results']);
  expect(defaultTab(p('piece-morning-routine'))).toBe('edit');
  expect(defaultTab(p('piece-shortcut'))).toBe('shots');
});
