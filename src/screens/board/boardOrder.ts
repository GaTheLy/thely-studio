import type { Piece, Stage } from '../../domain/types';

export type BoardOrder = Partial<Record<Stage, string[]>>;

const STORAGE_KEY = 'thely.board.order.v1';

export function loadBoardOrder(): BoardOrder {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as BoardOrder;
  } catch {
    return {};
  }
}

export function saveBoardOrder(order: BoardOrder): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
  } catch {
    // ignore storage quota / private mode failures
  }
}

/**
 * Applies a saved manual card order on top of the default sorted column list.
 * Any piece not yet in `savedIds` keeps its default relative position at the end.
 */
export function applyColumnOrder(pieces: Piece[], savedIds?: string[]): Piece[] {
  if (!savedIds || savedIds.length === 0) return pieces;
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const ordered: Piece[] = [];
  const seen = new Set<string>();
  for (const id of savedIds) {
    const p = byId.get(id);
    if (p && !seen.has(id)) {
      ordered.push(p);
      seen.add(id);
    }
  }
  for (const p of pieces) {
    if (!seen.has(p.id)) ordered.push(p);
  }
  return ordered;
}

/**
 * Places `pieceId` at `toIndex` inside a column's ID list (handling both same-column
 * reordering and cross-column insertion).
 */
export function placeInColumn(currentIds: string[], pieceId: string, toIndex: number): string[] {
  const without = currentIds.filter((id) => id !== pieceId);
  const clamped = Math.max(0, Math.min(toIndex, without.length));
  return [...without.slice(0, clamped), pieceId, ...without.slice(clamped)];
}
