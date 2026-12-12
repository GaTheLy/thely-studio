// Agent tools. Each mutates the db through the store with change metadata, so it
// records an AgentChange with undo patches. Names match docs/DOMAIN.md and the future cde-mcp.
import { PLATFORM_NAMES } from '../../domain/board';
import { addDays, datePart, fmtDay, timePart } from '../../domain/dates';
import { DEFAULT_POST_TIMES, proposePlan, type PlanIdea } from '../../domain/planner';
import { prepTasks, scriptFromBrief } from '../../domain/ideas';
import { outputMoveEffects } from '../../domain/moves';
import { slips } from '../../domain/slips';
import type { AgentChange, ID, ISODate, Output } from '../../domain/types';
import type { RescheduleTarget } from '../types';
import { MOCK_TODAY } from './clock';
import { newId, type Store } from './store';

const mustChange = (c: AgentChange | undefined) => {
  if (!c) throw new Error('The tool ran without recording a change.');
  return c;
};

/** propose_plan: creates a draft plan, or a new version of the current draft. Nothing reaches the board. */
export function proposePlanTool(store: Store, req: { weekStart: ISODate; ideas: PlanIdea[] }, today: ISODate = MOCK_TODAY) {
  const db = store.read();
  const proposal = proposePlan(req, db, today);
  const draft = Object.values(db.plans).find((p) => p.status === 'draft' && p.weekStart === req.weekStart);
  const id = draft?.id ?? newId('plan');
  const { change } = store.write(
    (tx) =>
      tx.put('plans', id, {
        id,
        status: 'draft',
        weekStart: req.weekStart,
        version: (draft?.version ?? 0) + 1,
        slots: proposal.slots.map((s) => ({ ...s, id: newId('slot') })),
        notes: proposal.weekNotes,
      }),
    {
      tool: 'propose_plan',
      summary: `Draft plan for the week of ${fmtDay(req.weekStart, true)}`,
      detail: `${proposal.slots.length} pieces · ${proposal.planned} h of ${proposal.available} h`,
      target: { kind: 'plan', id },
    },
  );
  return { planId: id, proposal, change: mustChange(change) };
}

/** queue_plan: only after the user approves. Pieces in Queued, outputs with dates, work blocks, finds attached. */
export function queuePlan(store: Store, planId: ID): AgentChange {
  const plan = store.read().plans[planId];
  if (!plan || plan.status !== 'draft') throw new Error('Only a draft plan can be approved.');
  const posts = plan.slots.reduce((n, s) => n + s.platforms.length + (s.extraOutputs?.length ?? 0), 0);

  const { change } = store.write(
    (tx) => {
      const { templates } = tx.db.settings;
      for (const slot of plan.slots) {
        const pieceId = newId('piece');
        const t = templates[slot.format];
        const topicId = slot.findIds.map((f) => tx.db.finds[f]?.topicId).find(Boolean);
        const idea = slot.ideaId ? tx.db.ideas[slot.ideaId] : undefined;
        tx.put('pieces', pieceId, {
          id: pieceId, title: slot.title, format: slot.format, stage: 'queued', targetDate: slot.publishDate,
          scriptStyle: t.scriptStyle, hasShotList: t.shotList, planId, findIds: slot.findIds, topicId, createdBy: 'agent', ideaId: idea?.id,
        });
        // The script starts from the brief; the caption goes onto the main posts; Needs and reading become prep tasks.
        tx.put('scripts', pieceId, { pieceId, version: 1, blocks: idea ? scriptFromBrief(idea, newId) : [] });
        const caption = idea?.brief.fields.caption?.text.trim() || undefined;
        const add = (platform: Output['platform'], kind: Output['kind'], label: string) => {
          const id = newId('out');
          tx.put('outputs', id, { id, pieceId, platform, kind, label, status: 'draft', scheduledAt: `${slot.publishDate}T${DEFAULT_POST_TIMES[platform]}`, ...(kind === 'main' && caption ? { caption } : {}) });
        };
        if (idea) {
          for (const p of prepTasks(idea, slot.publishDate)) {
            const id = newId('task');
            tx.put('tasks', id, { id, pieceId, title: p.title, due: p.due, done: false, source: { kind: 'agent' } });
          }
          tx.put('ideas', idea.id, { ...idea, pieceId });
        }
        slot.platforms.forEach((p) => add(p, 'main', PLATFORM_NAMES[p]));
        slot.extraOutputs?.forEach((x) => add(x.platform, x.kind, x.label));
        for (const w of slot.work) {
          const id = newId('wb');
          tx.put('blocks', id, { id, pieceId, kind: w.kind, date: w.date, hours: w.hours, time: w.kind === 'shoot' ? '07:00' : w.kind === 'export-due' ? '18:00' : undefined });
        }
      }
      tx.update('plans', planId, { status: 'approved' });
    },
    {
      tool: 'queue_plan',
      summary: `Queued ${plan.slots.length} pieces, ${posts} posts`,
      detail: `Week of ${fmtDay(plan.weekStart, true)}`,
      target: { kind: 'plan', id: planId },
    },
  );
  return mustChange(change);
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
    { tool: 'reschedule', summary: title, detail: `Everything moves ${shift} days, posts included`, target: { kind: 'piece', id: slip.pieceId } },
  );
  return mustChange(change);
}
