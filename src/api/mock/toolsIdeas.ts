// Agent tools for the Ideas flow: research_topic, and propose_plan when adding to a plan.
import { emptyFormatBrief, FORMAT_PLATFORMS } from '../../domain/ideas';
import { fmtDay } from '../../domain/dates';
import { proposePlan } from '../../domain/planner';
import type { AgentChange, BriefKey, Format, ID, ISODate, PlanIdea } from '../../domain/types';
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

// ---- Ideas (M4b) ----

/** Which pillar a research topic feeds: the mock's stand-in for the agent's judgement. */
const PILLAR_FOR_TOPIC: Record<string, string> = { 'topic-remote': 'pillar-habits', 'topic-focus': 'pillar-habits', 'topic-desk': 'pillar-desk', 'topic-tools': 'pillar-tools' };

/** suggest_ideas: turns this morning's finds that aren't ideas yet into a new list. */
export function suggestIdeas(store: Store, today: ISODate = MOCK_TODAY, max = 5) {
  const db = store.read();
  const used = new Set(Object.values(db.ideas).flatMap((i) => i.findIds));
  const fresh = Object.values(db.finds).filter((f) => f.kind === 'find' && f.savedAt.startsWith(today) && !used.has(f.id)).slice(0, max);
  if (fresh.length === 0) return undefined;
  const listId = newId('list');
  const formats: Format[] = ['short', 'article', 'carousel'];
  const { change } = store.write(
    (tx) => {
      tx.put('ideaLists', listId, { id: listId, name: 'Ideas from this morning', description: 'From today’s finds, tied to your pillars', createdBy: 'agent', createdAt: mockNow() });
      fresh.forEach((f, i) => {
        const id = newId('idea');
        const format = formats[i % formats.length] ?? 'short';
        const counted = /upvotes|comments/.test(f.why);
        const news = /verge|wirecutter|weekly/i.test(f.source);
        const pillarId = f.topicId ? PILLAR_FOR_TOPIC[f.topicId] : undefined;
        const pillar = tx.db.settings.strategy.pillars.find((p) => p.id === pillarId);
        tx.put('ideas', id, {
          id, title: f.title, pillarId: pillar?.id,
          formats: [{ id: newId('fmt'), format, platforms: FORMAT_PLATFORMS[format].filter((p) => tx.db.settings.templates[format].platforms.includes(p)), brief: emptyFormatBrief() }],
          patternId: counted ? 'pattern-number' : news ? 'pattern-news' : 'pattern-side',
          whyNow: { text: f.why, source: f.source, at: f.savedAt, findIds: [f.id] },
          listIds: [listId], findIds: [f.id],
          brief: { sources: [{ id: newId('src'), title: `${f.source}: ${f.title}`, note: 'The find this came from' }], learnFrom: [], needs: [], sequels: [] },
          createdBy: 'agent', createdAt: mockNow(),
        });
      });
    },
    { tool: 'suggest_ideas', summary: `${fresh.length} ideas from this morning's finds`, detail: 'Ideas from this morning', target: { kind: 'idea', id: listId } },
  );
  return { listId, count: fresh.length, change: must(change) };
}

export interface BriefWrite {
  fields?: Partial<Record<BriefKey, string>>;
  hookOptions?: string[];
  sources?: { title: string; note?: string }[];
  learnFrom?: { title: string; why: string }[];
  needs?: string[];
}

/**
 * write_brief (or propose_variations for hooks): fills fields the user hasn't touched;
 * on fields they have, it only attaches a suggestion. Lists are added to, never replaced.
 */
export function writeBrief(store: Store, ideaId: ID, write: BriefWrite, meta: { tool: 'write_brief' | 'propose_variations' | 'research_topic'; summary: string; detail: string }, formatId?: ID) {
  const idea = store.read().ideas[ideaId];
  if (!idea) throw new Error("Couldn't find that idea.");
  const fmt = idea.formats.find((f) => f.id === formatId) ?? idea.formats[0];
  if ((write.fields || write.hookOptions) && !fmt) throw new Error('This idea has no format to write a brief for.');
  const suggested: BriefKey[] = [];
  const { change } = store.write(
    (tx) => {
      const fields = { ...(fmt?.brief.fields ?? {}) };
      for (const [k, text] of Object.entries(write.fields ?? {}) as [BriefKey, string][]) {
        const f = fields[k];
        if (f?.userEdited) {
          fields[k] = { ...f, suggestion: { id: newId('sg'), text } };
          suggested.push(k);
        } else fields[k] = { text, author: 'agent', userEdited: false };
      }
      tx.put('ideas', ideaId, {
        ...idea,
        formats: idea.formats.map((f) =>
          f.id === fmt?.id ? { ...f, brief: { fields, hookOptions: write.hookOptions ? write.hookOptions.map((text) => ({ id: newId('hk'), text })) : f.brief.hookOptions } } : f,
        ),
        brief: {
          ...idea.brief,
          sources: [...idea.brief.sources, ...(write.sources ?? []).map((s) => ({ id: newId('src'), ...s }))],
          learnFrom: [...idea.brief.learnFrom, ...(write.learnFrom ?? []).map((l) => ({ id: newId('lf'), ...l, done: false }))],
          needs: [...idea.brief.needs, ...(write.needs ?? []).map((text) => ({ id: newId('nd'), text, done: false }))],
        },
      });
    },
    { ...meta, target: { kind: 'idea', id: ideaId } },
  );
  return { change: must(change), suggested };
}
