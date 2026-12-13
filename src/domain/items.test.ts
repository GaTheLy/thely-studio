import { expect, test } from 'vitest';
import { applyItemOp, applyResearchChange } from './items';
import type { IdeaBrief } from './types';

const list = [{ id: 'a', t: 'A' }, { id: 'b', t: 'B' }, { id: 'c', t: 'C' }];

test('a removed item comes back where it was, even after other edits', () => {
  const removed = applyItemOp(list, { kind: 'remove', id: 'b' });
  // Another edit lands before the Undo; it survives.
  const edited = applyItemOp(removed, { kind: 'edit', id: 'c', patch: { t: 'C2' } });
  expect(applyItemOp(edited, { kind: 'add', item: { id: 'b', t: 'B' }, at: 1 })).toEqual([{ id: 'a', t: 'A' }, { id: 'b', t: 'B' }, { id: 'c', t: 'C2' }]);
});

test('adding an item that is already there changes nothing; a position past the end appends', () => {
  expect(applyItemOp(list, { kind: 'add', item: { id: 'a', t: 'again' } })).toBe(list);
  expect(applyItemOp(list, { kind: 'add', item: { id: 'd', t: 'D' }, at: 9 }).map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']);
});

test('a research change touches only its own list', () => {
  const brief: IdeaBrief = { prep: [{ id: 'p', text: 'Buy a tripod', done: false }], sources: [{ id: 's', title: 'Wirecutter' }] };
  const ticked = applyResearchChange(brief, { list: 'prep', op: { kind: 'edit', id: 'p', patch: { done: true } } });
  expect(ticked.prep[0]?.done).toBe(true);
  expect(ticked.sources).toBe(brief.sources);
});
