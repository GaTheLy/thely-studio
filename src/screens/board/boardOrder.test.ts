import { describe, expect, it } from 'vitest';
import { archivedPublished } from '../../domain/board';
import type { Piece } from '../../domain/types';
import { applyColumnOrder, placeInColumn } from './boardOrder';

const piece = (id: string): Piece => ({
  id,
  title: `Piece ${id}`,
  format: 'short',
  stage: 'writing',
  scriptStyle: 'doc',
  hasShotList: true,
  ideaId: `idea-${id}`,
  findIds: [],
  createdBy: 'user',
});

describe('boardOrder', () => {
  it('applies saved order and appends unsaved pieces at the end', () => {
    const pieces = [piece('a'), piece('b'), piece('c'), piece('d')];
    const ordered = applyColumnOrder(pieces, ['c', 'a', 'deleted-id']);
    expect(ordered.map((p) => p.id)).toEqual(['c', 'a', 'b', 'd']);
  });

  it('reorders a piece up or down within the same column', () => {
    expect(placeInColumn(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
    expect(placeInColumn(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a']);
    expect(placeInColumn(['a', 'b', 'c'], 'a', 99)).toEqual(['b', 'c', 'a']);
  });

  it('inserts a piece from another column at the exact dropped index', () => {
    expect(placeInColumn(['a', 'b'], 'x', 1)).toEqual(['a', 'x', 'b']);
    expect(placeInColumn([], 'x', 0)).toEqual(['x']);
  });

  it('archives only published pieces older than 7 days, newest first', () => {
    const recent: Piece = { ...piece('recent'), stage: 'published', targetDate: '2026-12-12' };
    const old1: Piece = { ...piece('old1'), stage: 'published', targetDate: '2026-11-20' };
    const old2: Piece = { ...piece('old2'), stage: 'published', targetDate: '2026-12-01' };
    const writing: Piece = { ...piece('w'), stage: 'writing', targetDate: '2026-11-01' };
    const archived = archivedPublished([recent, old1, old2, writing], [], '2026-12-16');
    expect(archived.map((p) => p.id)).toEqual(['old2', 'old1']);
  });
});
