// Agent tools for the Ideas flow: research_topic, suggest_ideas (a list, or one idea) and write_brief.
import { emptyBrief } from '../../domain/ideas';
import type { AgentChange, Format, ID, Idea, ISODate } from '../../domain/types';
import { MOCK_TODAY, mockNow } from './clock';
import { newId, type Store } from './store';

const must = (c: AgentChange | undefined) => {
  if (!c) throw new Error('The tool ran without recording a change.');
  return c;
};

/** research_topic: saves a brief (a Find of kind "brief") to Finds. */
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
          id, title: f.title, notes: '', suggestedFormat: format, pillarId: pillar?.id,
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

/** suggest_ideas for one idea the user asked for ("Add a desk tour video"). It lands in Ideas; nothing is made yet. */
export function addIdea(store: Store, title: string, suggestedFormat: Format) {
  const id = newId('idea');
  const idea: Idea = { id, title, notes: '', suggestedFormat, listIds: [], findIds: [], brief: emptyBrief(), createdBy: 'agent', createdAt: mockNow() };
  const { change } = store.write((tx) => tx.put('ideas', id, idea), { tool: 'suggest_ideas', summary: '1 idea', detail: title, target: { kind: 'idea', id } });
  return { idea, change: must(change) };
}

export interface BriefWrite {
  sources?: { title: string; note?: string }[];
  learnFrom?: { title: string; why: string }[];
  needs?: string[];
}

/** write_brief: adds to the idea's research (sources, reading, needs). Lists are added to, never replaced. */
export function writeBrief(store: Store, ideaId: ID, write: BriefWrite, meta: { tool: 'write_brief' | 'research_topic'; summary: string; detail: string }) {
  const idea = store.read().ideas[ideaId];
  if (!idea) throw new Error("Couldn't find that idea.");
  const { change } = store.write(
    (tx) =>
      tx.put('ideas', ideaId, {
        ...idea,
        brief: {
          ...idea.brief,
          sources: [...idea.brief.sources, ...(write.sources ?? []).map((s) => ({ id: newId('src'), ...s }))],
          learnFrom: [...idea.brief.learnFrom, ...(write.learnFrom ?? []).map((l) => ({ id: newId('lf'), ...l, done: false }))],
          needs: [...idea.brief.needs, ...(write.needs ?? []).map((text) => ({ id: newId('nd'), text, done: false }))],
        },
      }),
    { ...meta, target: { kind: 'idea', id: ideaId } },
  );
  return { change: must(change) };
}
