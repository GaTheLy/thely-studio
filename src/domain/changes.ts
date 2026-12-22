import { defaultTab, openTabs, type PieceTab } from './board';
import type { AgentChange, Db, ID, ISODate } from './types';

/**
 * Pieces, outputs and settings (`strategy`, `voice`) the agent changed today (and hasn't been undone), mapped to the
 * newest change. These get the accent caret; the caret links to that receipt.
 */
export function changedToday(db: Db, today: ISODate): Map<ID, ID> {
  const marks = new Map<ID, ID>();
  for (const c of Object.values(db.changes)) {
    if (c.undone || !c.at.startsWith(today)) continue;
    const ids = [c.target?.id, ...c.undo.filter((p) => p.table === 'pieces' || p.table === 'outputs' || p.table === 'settings').map((p) => p.id)];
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

/**
 * Where a receipt's Open goes: the thing it changed. Script changes open the script (or draft),
 * a new shot list opens the shot list, anything else on a piece opens its piece on the stage's tab.
 * `phone`: the phone's routes, where a piece's tab is `?tab=`, and a post's change opens the Publish tab once it's open.
 */
export function changePath(change: AgentChange, db: Db, phone = false): string | undefined {
  const t = change.target;
  const m = phone ? '/m' : '';
  const piece = (id: ID, tab: PieceTab) => (phone ? `/m/pieces/${id}?tab=${tab}` : `/pieces/${id}/${tab}`);
  if (t?.kind === 'idea') return db.ideas[t.id] ? `${m}/ideas/${t.id}` : `${m}/ideas`;
  if (t?.kind === 'find') return `${m}/ideas/finds`;
  if (t?.kind === 'settings') return phone ? undefined : '/workspace/content';
  const writing = (id: ID): PieceTab => (db.pieces[id]?.format === 'article' ? 'draft' : 'script');
  if (t?.kind === 'script' && db.pieces[t.id]) return piece(t.id, writing(t.id));
  if (change.tool === 'set_shot_list' && t && db.pieces[t.id]?.hasShotList) return piece(t.id, 'shots');
  const task = t?.kind === 'task' ? db.tasks[t.id] : undefined;
  if (task?.source?.kind === 'script-line') return piece(task.pieceId, writing(task.pieceId));
  const pieceId =
    t?.kind === 'piece' ? t.id : t?.kind === 'output' ? db.outputs[t.id]?.pieceId : t?.kind === 'shot' ? db.shots[t.id]?.pieceId : task?.pieceId;
  const p = pieceId ? db.pieces[pieceId] : undefined;
  if (!p) return undefined;
  return piece(p.id, phone && t?.kind === 'output' && openTabs(p).includes('publish') ? 'publish' : defaultTab(p));
}
