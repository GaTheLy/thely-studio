import { count } from '../../domain/dates';
// Agent tools for the Ideas flow: research_topic, suggest_ideas (a list, or one idea) and write_brief.
import { emptyBrief } from '../../domain/ideas';
import type { AgentChange, Format, ID, Idea, ISODate } from '../../domain/types';
import { MOCK_TODAY } from './clock';
import { newId, type Store } from './store';

const must = (c: AgentChange | undefined) => {
  if (!c) throw new Error('Nothing changed. Try again.');
  return c;
};

/** research_topic: saves a brief (a Find of kind "brief") to Finds. */
export function researchTopic(store: Store, question: string, findings: { text: string; sourceCount: number }[], sources: string[]) {
  const id = newId('brief');
  const { change } = store.write(
    (tx) =>
      tx.put('finds', id, {
        id, kind: 'brief', source: `${sources.length} sources`, title: question, why: 'Research you asked for',
        findings, sources, sourceCount: sources.length, savedAt: store.now(),
      }),
    { tool: 'research_topic', summary: `Brief: ${question}`, detail: `${sources.length} sources · ${findings.length} findings`, target: { kind: 'find', id } },
  );
  return { briefId: id, change: must(change) };
}

// ---- Ideas (M4b) ----

/** Which pillar a research topic feeds: the mock's stand-in for the agent's judgement. */
const PILLAR_FOR_TOPIC: Record<string, string> = { 'topic-engineer': 'pillar-engineer', 'topic-academy': 'pillar-academy', 'topic-math': 'pillar-math', 'topic-ai': 'pillar-ai' };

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
      tx.put('ideaLists', listId, { id: listId, name: 'Ideas from this morning', description: "From today's finds, tied to your pillars", createdBy: 'agent', createdAt: store.now() });
      fresh.forEach((f, i) => {
        const id = newId('idea');
        const format = formats[i % formats.length] ?? 'short';
        const counted = /upvotes|comments/.test(f.why);
        const news = /hacker news|weekly/i.test(f.source);
        const pillarId = f.topicId ? PILLAR_FOR_TOPIC[f.topicId] : undefined;
        const pillar = tx.db.settings.strategy.pillars.find((p) => p.id === pillarId);
        tx.put('ideas', id, {
          id, title: f.title, notes: '', suggestedFormat: format, pillarId: pillar?.id,
          patternId: counted ? 'pattern-number' : news ? 'pattern-news' : 'pattern-side',
          whyNow: { text: f.why, source: f.source, at: f.savedAt, findIds: [f.id] },
          listIds: [listId], findIds: [f.id],
          brief: { sources: [{ id: newId('src'), title: `${f.source}: ${f.title}`, note: 'The find this came from', ...(f.url ? { url: f.url } : {}) }], prep: [] },
          createdBy: 'agent', createdAt: store.now(),
        });
      });
    },
    { tool: 'suggest_ideas', summary: `${count(fresh.length, 'idea')} from this morning's finds`, detail: 'Ideas from this morning', target: { kind: 'idea', id: listId } },
  );
  return { listId, count: fresh.length, change: must(change) };
}

/** suggest_ideas for one idea the user asked for ("Add a desk tour video"). It lands in Ideas; nothing is made yet. */
export function addIdea(store: Store, title: string, suggestedFormat: Format, extra: { notes?: string; pillarId?: ID } = {}) {
  const id = newId('idea');
  const idea: Idea = { id, title, notes: '', suggestedFormat, listIds: [], findIds: [], brief: emptyBrief(), createdBy: 'agent', createdAt: store.now(), ...extra };
  const { change } = store.write((tx) => tx.put('ideas', id, idea), { tool: 'suggest_ideas', summary: '1 idea', detail: title, target: { kind: 'idea', id } });
  return { idea, change: must(change) };
}

export interface BriefWrite {
  notes?: string;
  sources?: { title: string; note?: string; url?: string }[];
  prep?: { text: string; note?: string; url?: string }[];
  replaceNotes?: boolean;
  replaceSources?: boolean;
  replacePrep?: boolean;
}

/**
 * write_brief: updates an idea's notes, research sources, and prep checklist in one atomic Undo-able write.
 * Appends by default; pass replaceNotes / replaceSources / replacePrep to replace or clear when explicitly requested.
 */
export function writeBrief(store: Store, ideaId: ID, write: BriefWrite, meta: { tool: 'write_brief' | 'research_topic'; summary: string; detail: string }) {
  const idea = store.read().ideas[ideaId];
  if (!idea) throw new Error("Couldn't find that idea.");
  const trimmedNotes = write.notes?.trim() ?? '';
  const nextNotes = write.replaceNotes
    ? trimmedNotes
    : trimmedNotes
      ? idea.notes.trim()
        ? `${idea.notes.trim()}\n\n${trimmedNotes}`
        : trimmedNotes
      : idea.notes;
  const newSources = (write.sources ?? []).map((s) => ({ id: newId('src'), ...s }));
  const newPrep = (write.prep ?? []).map((p) => ({ id: newId('prep'), ...p, done: false }));
  const nextSources = write.replaceSources ? newSources : [...idea.brief.sources, ...newSources];
  const nextPrep = write.replacePrep ? newPrep : [...idea.brief.prep, ...newPrep];
  const { change } = store.write(
    (tx) =>
      tx.put('ideas', ideaId, {
        ...idea,
        notes: nextNotes,
        brief: {
          ...idea.brief,
          sources: nextSources,
          prep: nextPrep,
        },
      }),
    { ...meta, target: { kind: 'idea', id: ideaId } },
  );
  return { change: must(change) };
}
