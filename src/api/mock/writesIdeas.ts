// User writes for ideas. No receipts; brief fields the user types in become theirs for good.
import { emptyBrief, toPlanIdea } from '../../domain/ideas';
import { planWeek, proposePlan } from '../../domain/planner';
import type { BriefKey, Format, ID, Idea } from '../../domain/types';
import { MOCK_TODAY, mockNow } from './clock';
import { newId, type Store, type Tx } from './store';

const touch = (tx: Tx, id: ID, fn: (idea: Idea) => Idea) => tx.put('ideas', id, fn(tx.must('ideas', id)));
const developing = (i: Idea): Idea => (i.status === 'new' ? { ...i, status: 'developing' } : i);

export function ideaWrites(store: Store) {
  const w = <R>(fn: (tx: Tx) => R) => store.write(fn).result;
  return {
    createIdea: ({ title, format, pillarId, fromFindId }: { title: string; format: Format; pillarId?: ID; fromFindId?: ID }): ID =>
      w((tx) => {
        const id = newId('idea');
        const find = fromFindId ? tx.get('finds', fromFindId) : undefined;
        tx.put('ideas', id, {
          id, title: title.trim() || find?.title || 'Untitled idea', format, platforms: tx.db.settings.templates[format].platforms, pillarId,
          whyNow: find ? { text: find.why, source: find.source, at: find.savedAt, findIds: [find.id] } : undefined,
          shelfLife: find ? 'few-weeks' : 'evergreen', status: 'new', listIds: [], findIds: find ? [find.id] : [],
          brief: emptyBrief(), createdBy: 'user', createdAt: mockNow(),
        });
        return id;
      }),
    updateIdea: (id: ID, patch: Partial<Idea>) =>
      w((tx) => touch(tx, id, (i) => ({ ...i, ...patch, ...(patch.format && !patch.platforms ? { platforms: tx.db.settings.templates[patch.format].platforms } : {}) }))),
    updateBriefField: (ideaId: ID, key: BriefKey, text: string) =>
      w((tx) => touch(tx, ideaId, (i) => developing({ ...i, brief: { ...i.brief, fields: { ...i.brief.fields, [key]: { ...i.brief.fields[key], text, author: 'user', userEdited: true } } } }))),
    resolveBriefSuggestion: (ideaId: ID, key: BriefKey, accept: boolean) =>
      w((tx) =>
        touch(tx, ideaId, (i) => {
          const f = i.brief.fields[key];
          if (!f?.suggestion) throw new Error('That suggestion is already handled.');
          return { ...i, brief: { ...i.brief, fields: { ...i.brief.fields, [key]: { ...f, text: accept ? f.suggestion.text : f.text, suggestion: undefined } } } };
        }),
      ),
    pickHook: (ideaId: ID, optionId: ID) =>
      w((tx) =>
        touch(tx, ideaId, (i) => {
          const opt = i.brief.hookOptions?.find((o) => o.id === optionId);
          if (!opt) throw new Error("Couldn't find that hook.");
          return developing({ ...i, brief: { ...i.brief, fields: { ...i.brief.fields, hook: { text: opt.text, author: 'user', userEdited: true } } } });
        }),
      ),
    toggleBriefItem: (ideaId: ID, list: 'learnFrom' | 'needs', itemId: ID) =>
      w((tx) => touch(tx, ideaId, (i) => ({ ...i, brief: { ...i.brief, [list]: i.brief[list].map((x) => (x.id === itemId ? { ...x, done: !x.done } : x)) } }))),

    addIdeaToPlan: (ideaId: ID): ID =>
      w((tx) => {
        const idea = tx.must('ideas', ideaId);
        const draft = Object.values(tx.db.plans).filter((p) => p.status === 'draft').pop();
        const weekStart = draft?.weekStart ?? planWeek(tx.db, MOCK_TODAY).weekStart;
        // The user chose this idea, so it goes in even if the week runs over; the meter shows it.
        const proposal = proposePlan({ weekStart, ideas: [toPlanIdea(idea, tx.db)], taken: draft?.slots ?? [], ignoreCapacity: true }, tx.db, MOCK_TODAY);
        const slot = proposal.slots[0];
        if (!slot) throw new Error("Couldn't find a day for it.");
        const planId = draft?.id ?? newId('plan');
        const notes = draft ? draft.notes : proposePlan({ weekStart, ideas: [] }, tx.db, MOCK_TODAY).weekNotes;
        tx.put('plans', planId, { id: planId, status: 'draft', weekStart, version: draft?.version ?? 1, slots: [...(draft?.slots ?? []), { ...slot, id: newId('slot') }], notes });
        return planId;
      }),
  };
}
