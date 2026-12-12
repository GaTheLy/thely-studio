import type { Db, ID, ISODate } from './types';

/**
 * Pieces and outputs the agent changed today (and hasn't been undone), mapped to the
 * newest change. These get the accent caret; the caret links to that receipt.
 */
export function changedToday(db: Db, today: ISODate): Map<ID, ID> {
  const marks = new Map<ID, ID>();
  for (const c of Object.values(db.changes)) {
    if (c.undone || !c.at.startsWith(today)) continue;
    const ids = [c.target?.id, ...c.undo.filter((p) => p.table === 'pieces' || p.table === 'outputs').map((p) => p.id)];
    for (const id of ids) {
      if (!id) continue;
      marks.set(id, c.id);
      const pieceId = db.outputs[id]?.pieceId;
      if (pieceId) marks.set(pieceId, c.id);
    }
  }
  return marks;
}

export const changesToday = (db: Db, today: ISODate) => Object.values(db.changes).filter((c) => c.at.startsWith(today));
