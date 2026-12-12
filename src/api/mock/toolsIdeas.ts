// Agent tools for the Ideas flow: research_topic, and propose_plan when adding to a plan.
import { fmtDay } from '../../domain/dates';
import { proposePlan } from '../../domain/planner';
import type { AgentChange, ID, ISODate, PlanIdea } from '../../domain/types';
import { MOCK_TODAY, mockNow } from './clock';
import { newId, type Store } from './store';

const must = (c: AgentChange | undefined) => {
  if (!c) throw new Error('The tool ran without recording a change.');
  return c;
};

/** research_topic: saves a brief (a Find of kind "brief") to the inbox. */
export function researchTopic(store: Store, question: string, findings: { text: string; sourceCount: number }[], sources: string[]) {
  const id = newId('brief');
  const { change } = store.write(
    (tx) =>
      tx.put('finds', id, {
        id, kind: 'brief', source: `${sources.length} sources`, title: question, why: 'Research you asked for',
        findings, sources, sourceCount: sources.length, savedAt: mockNow(),
      }),
    { tool: 'research_topic', summary: `Brief: ${question}`, detail: `${sources.length} sources · ${findings.length} findings`, target: { kind: 'find', id } },
  );
  return { briefId: id, change: must(change) };
}

/**
 * propose_plan, adding one idea to the draft (a new version). `replace` swaps out a slot;
 * `ignoreCapacity` is "Add it anyway". Returns nothing added if it doesn't fit.
 */
export function addToPlan(store: Store, planId: ID, idea: PlanIdea, opts: { replace?: ID; ignoreCapacity?: boolean; today?: ISODate } = {}) {
  const db = store.read();
  const plan = db.plans[planId];
  if (!plan || plan.status !== 'draft') throw new Error('That plan is no longer a draft.');
  const kept = plan.slots.filter((s) => s.id !== opts.replace);
  const proposal = proposePlan({ weekStart: plan.weekStart, ideas: [idea], taken: kept, ignoreCapacity: opts.ignoreCapacity }, db, opts.today ?? MOCK_TODAY);
  const added = proposal.slots[0];
  if (!added) return { added: undefined, proposal };
  const replaced = plan.slots.find((s) => s.id === opts.replace);
  const { change } = store.write(
    (tx) => tx.put('plans', planId, { ...plan, version: plan.version + 1, slots: [...kept, { ...added, id: newId('slot') }] }),
    {
      tool: 'propose_plan',
      summary: replaced ? `Swapped "${replaced.title}" for "${idea.title}"` : `Added "${idea.title}" to the plan`,
      detail: `${fmtDay(added.publishDate, true)} · ${proposal.planned} h of ${proposal.available} h · v${plan.version + 1}`,
      target: { kind: 'plan', id: planId },
    },
  );
  return { added, proposal, change: must(change) };
}
