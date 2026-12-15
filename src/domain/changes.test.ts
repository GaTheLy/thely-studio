import { expect, test } from 'vitest';
import { seedDb } from '../api/mock/seed';
import { changePath } from './changes';
import type { AgentChange } from './types';

const change = (target: AgentChange['target'], tool = 'move_piece'): AgentChange => ({ id: 'c', at: '2026-12-12T09:00', tool, summary: '', detail: '', target, undo: [], undone: false });

test("a receipt opens what it changed: Mac paths on the Mac, the phone's pages on the phone", () => {
  const db = seedDb();
  const piece = change({ kind: 'piece', id: 'piece-morning-routine' });
  expect(changePath(piece, db)).toBe('/pieces/piece-morning-routine/edit');
  expect(changePath(piece, db, true)).toBe('/m/pieces/piece-morning-routine?tab=edit');
  // A post's receipt opens the Publish tab on the phone (unlocked from Queued); on Mac it opens the piece's default stage tab.
  expect(changePath(change({ kind: 'output', id: 'out-mr-youtube' }), db, true)).toBe('/m/pieces/piece-morning-routine?tab=publish');
  expect(changePath(change({ kind: 'output', id: 'out-mr-youtube' }), db)).toBe('/pieces/piece-morning-routine/edit');
  const ready = Object.values(db.outputs).find((o) => o.pieceId === 'piece-phone-grey');
  if (!ready) throw new Error('seed has no output on piece-phone-grey');
  expect(changePath(change({ kind: 'output', id: ready.id }), db, true)).toBe(`/m/pieces/${ready.pieceId}?tab=publish`);
  expect(changePath(change({ kind: 'shot', id: 'shot-sc-01' }), db, true)).toBe('/m/pieces/piece-shortcut?tab=shots');
  expect(changePath(change({ kind: 'script', id: 'piece-year-daily' }), db)).toBe('/pieces/piece-year-daily/draft');
  expect(changePath(change({ kind: 'script', id: 'piece-year-daily' }), db, true)).toBe('/m/pieces/piece-year-daily?tab=draft');
  expect(changePath(change({ kind: 'piece', id: 'piece-shortcut' }, 'set_shot_list'), db, true)).toBe('/m/pieces/piece-shortcut?tab=shots');
  expect(changePath(change({ kind: 'idea', id: 'idea-four-day' }), db, true)).toBe('/m/ideas/idea-four-day');
  expect(changePath(change({ kind: 'idea', id: 'gone' }), db)).toBe('/ideas');
  expect(changePath(change({ kind: 'find', id: 'x' }), db, true)).toBe('/m/ideas/finds');
  expect(changePath(change({ kind: 'piece', id: 'gone' }), db, true)).toBeUndefined();
});
