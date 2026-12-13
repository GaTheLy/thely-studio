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

test('sequel angles are changed by their text', () => {
  const brief: IdeaBrief = { sources: [], learnFrom: [], needs: [], sequels: ['Part 2', 'A year later'] };
  const edited = applyResearchChange(brief, { list: 'sequels', op: { kind: 'edit', id: 'Part 2', patch: { text: 'Part two' } } });
  expect(edited.sequels).toEqual(['Part two', 'A year later']);
  expect(applyResearchChange(edited, { list: 'sequels', op: { kind: 'remove', id: 'A year later' } }).sequels).toEqual(['Part two']);
});
