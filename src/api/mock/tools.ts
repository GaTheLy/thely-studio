// Agent tools. Each mutates the db through the store with change metadata, so it
// records an AgentChange with undo patches. Names match docs/DOMAIN.md and the future cde-mcp.
import { addDays, count, datePart, fmtDay, timePart } from '../../domain/dates';
import { makePieces } from './handoff';
import { outputMoveEffects } from '../../domain/moves';
import { slips } from '../../domain/slips';
import type { AgentChange, ID, ISODate, PlanSlot } from '../../domain/types';
import type { RescheduleTarget } from '../types';
import { MOCK_TODAY } from './clock';
import { newId, type ChangeMeta, type Store } from './store';

const mustChange = (c: AgentChange | undefined) => {
  if (!c) throw new Error('Nothing changed. Try again.');
  return c;
};

/**
 * make_pieces: only after the user approves the agent's proposal. Each row is one piece of an
 * idea, made through the same handoff as Make it (empty script, posts, prep, work days).
 * One receipt for all of them.
 */
export function makePiecesTool(store: Store, rows: (Omit<PlanSlot, 'id'> & { ideaId: ID })[], meta: Omit<ChangeMeta, 'tool'>) {
  const { result: ids, change } = store.write((tx) => rows.flatMap((r) => makePieces(tx, r.ideaId, [r], 'agent')), { ...meta, tool: 'make_pieces' });
  return { ids, change: mustChange(change) };
}

export class DayOffError extends Error {}

/** reschedule: moves an output or a work block. Refuses days off unless the user said so. */
export function reschedule(store: Store, target: RescheduleTarget, opts: { allowDayOff?: boolean } = {}): AgentChange {
  const db = store.read();
  const newDate = target.kind === 'output' ? datePart(target.to) : target.to;
  if (!opts.allowDayOff && db.settings.daysOff.includes(newDate)) throw new DayOffError(`${fmtDay(newDate)} is a day off.`);

  if (target.kind === 'block') {
    const block = db.blocks[target.id];
    const piece = block && db.pieces[block.pieceId];
    if (!block || !piece) throw new Error("Couldn't find that work block.");
    const { change } = store.write((tx) => tx.update('blocks', block.id, { date: target.to }), {
      tool: 'reschedule', summary: piece.title, detail: `${block.kind} ${fmtDay(block.date)} → ${fmtDay(target.to, true)}`, target: { kind: 'piece', id: piece.id },
    });
    return mustChange(change);
  }

  const output = db.outputs[target.id];
  const piece = output && db.pieces[output.pieceId];
  if (!output?.scheduledAt || !piece) throw new Error("Couldn't find that post.");
  const oldDate = datePart(output.scheduledAt);
  const { change } = store.write(
    (tx) => {
      const fx = outputMoveEffects(tx.db, output.id, target.to);
      tx.update('outputs', output.id, fx.outputPatch);
      if (fx.piecePatch) tx.update('pieces', piece.id, fx.piecePatch);
    },
    { tool: 'reschedule', summary: piece.title, detail: `${fmtDay(oldDate)} → ${fmtDay(newDate, true)}, ${timePart(target.to)}`, target: { kind: 'output', id: output.id } },
  );
  return mustChange(change);
}

/** The user picked an option for a slip. Only now does anything change. */
export function resolveSlip(store: Store, slipId: string, optionId: string, today: ISODate = MOCK_TODAY): AgentChange {
  const slip = slips(store.read(), today).find((s) => s.id === slipId);
  const option = slip?.options.find((o) => o.id === optionId);
  if (!slip || !option) throw new Error('That slip is already handled.');
  const piece = store.read().pieces[slip.pieceId];
  const title = piece?.title ?? '';

  if (option.id === 'film' && option.date) {
    const date: ISODate = option.date;
    const { change } = store.write(
      (tx) => {
        tx.update('tasks', slip.taskId, { due: `${date}T07:00` });
        Object.values(tx.db.blocks)
          .filter((b) => b.pieceId === slip.pieceId && b.kind === 'broll' && b.date < today)
          .forEach((b) => tx.update('blocks', b.id, { date, time: '07:00' }));
      },
      { tool: 'reschedule', summary: title, detail: `${slip.title} → ${fmtDay(date)}, 07:00`, target: { kind: 'task', id: slip.taskId } },
    );
    return mustChange(change);
  }

  if (option.id === 'stock') {
    const { change } = store.write(
      (tx) => {
        tx.update('tasks', slip.taskId, { done: true });
        const id = newId('task');
        tx.put('tasks', id, { id, pieceId: slip.pieceId, title: 'Find stock clips for the missing shots', due: `${addDays(slip.blockDate, -1)}T18:00`, done: false, source: { kind: 'agent' } });
      },
      { tool: 'add_task', summary: title, detail: 'Use stock clips for the missing shots', target: { kind: 'piece', id: slip.pieceId } },
    );
    return mustChange(change);
  }

  const shift = option.shiftDays ?? 0;
  const { change } = store.write(
    (tx) => {
      for (const o of Object.values(tx.db.outputs)) {
        if (o.pieceId === slip.pieceId && o.scheduledAt && o.status !== 'posted') {
          tx.update('outputs', o.id, { scheduledAt: `${addDays(datePart(o.scheduledAt), shift)}T${timePart(o.scheduledAt)}` });
        }
      }
      for (const b of Object.values(tx.db.blocks)) {
        if (b.pieceId === slip.pieceId && b.date >= today) tx.update('blocks', b.id, { date: addDays(b.date, shift) });
      }
      for (const t of Object.values(tx.db.tasks)) {
        if (t.pieceId === slip.pieceId && !t.done && t.due) tx.update('tasks', t.id, { due: `${addDays(datePart(t.due), shift)}T${timePart(t.due)}` });
      }
      if (piece?.targetDate) tx.update('pieces', piece.id, { targetDate: addDays(piece.targetDate, shift) });
    },
    { tool: 'reschedule', summary: title, detail: `Everything moves ${count(shift, 'day')}, posts included`, target: { kind: 'piece', id: slip.pieceId } },
  );
  return mustChange(change);
}
