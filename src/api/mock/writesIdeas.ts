// User writes for ideas and their formats. No receipts; brief fields the user types in become theirs for good.
import { emptyBrief, emptyFormatBrief, FORMAT_PLATFORMS, formatOf, formatState, toPlanIdea } from '../../domain/ideas';
import { planWeek, proposePlan } from '../../domain/planner';
import type { BriefKey, Format, FormatBrief, ID, Idea, IdeaFormat, Platform } from '../../domain/types';
import { MOCK_TODAY, mockNow } from './clock';
import { newId, type Store, type Tx } from './store';

const touch = (tx: Tx, id: ID, fn: (idea: Idea) => Idea) => tx.put('ideas', id, fn(tx.must('ideas', id)));

/** Changes one format's brief. */
const touchBrief = (tx: Tx, ideaId: ID, formatId: ID, fn: (b: FormatBrief) => FormatBrief) =>
  touch(tx, ideaId, (i) => {
    if (!formatOf(i, formatId)) throw new Error("Couldn't find that format.");
    return { ...i, formats: i.formats.map((f) => (f.id === formatId ? { ...f, brief: fn(f.brief) } : f)) };
  });

/** Platforms for a format: the template's, limited to what that format can go to. */
const platformsFor = (tx: Tx, format: Format): Platform[] => {
  const fit = FORMAT_PLATFORMS[format];
  const t = tx.db.settings.templates[format].platforms.filter((p) => fit.includes(p));
  return t.length ? t : fit.slice(0, 1);
};

export function ideaWrites(store: Store) {
  const w = <R>(fn: (tx: Tx) => R) => store.write(fn).result;
  const newFormat = (tx: Tx, format: Format): IdeaFormat => ({ id: newId('fmt'), format, platforms: platformsFor(tx, format), brief: emptyFormatBrief() });
  return {
    createIdea: ({ title, format, pillarId, fromFindId }: { title: string; format: Format; pillarId?: ID; fromFindId?: ID }): ID =>
      w((tx) => {
        const id = newId('idea');
        const find = fromFindId ? tx.get('finds', fromFindId) : undefined;
        tx.put('ideas', id, {
          id, title: title.trim() || find?.title || 'Untitled idea', formats: [newFormat(tx, format)], pillarId,
          whyNow: find ? { text: find.why, source: find.source, at: find.savedAt, findIds: [find.id] } : undefined,
          listIds: [], findIds: find ? [find.id] : [],
          brief: emptyBrief(), createdBy: 'user', createdAt: mockNow(),
        });
        return id;
      }),
    updateIdea: (id: ID, patch: Partial<Pick<Idea, 'title' | 'pillarId' | 'patternId'>>) => w((tx) => touch(tx, id, (i) => ({ ...i, ...patch }))),

    /** Another way to tell the idea, with an empty brief of its own. */
    addIdeaFormat: (ideaId: ID, format: Format): ID =>
      w((tx) => {
        const f = newFormat(tx, format);
        touch(tx, ideaId, (i) => ({ ...i, formats: [...i.formats, f] }));
        return f.id;
      }),
    updateIdeaFormat: (ideaId: ID, formatId: ID, patch: Partial<Pick<IdeaFormat, 'platforms'>>) =>
      w((tx) => touch(tx, ideaId, (i) => ({ ...i, formats: i.formats.map((f) => (f.id === formatId ? { ...f, ...patch } : f)) }))),
    /** Only a format still in the bank: once it's planned or a piece, it stays. */
    removeIdeaFormat: (ideaId: ID, formatId: ID) =>
      w((tx) =>
        touch(tx, ideaId, (i) => {
          const f = formatOf(i, formatId);
          if (!f) throw new Error("Couldn't find that format.");
          if (formatState(tx.db, f).kind !== 'bank') throw new Error('It is already planned or on the board, so it stays.');
          if (i.formats.length === 1) throw new Error('An idea needs at least one format.');
          return { ...i, formats: i.formats.filter((x) => x.id !== formatId) };
        }),
      ),

    updateBriefField: (ideaId: ID, formatId: ID, key: BriefKey, text: string) =>
      w((tx) => touchBrief(tx, ideaId, formatId, (b) => ({ ...b, fields: { ...b.fields, [key]: { ...b.fields[key], text, author: 'user', userEdited: true } } }))),
    resolveBriefSuggestion: (ideaId: ID, formatId: ID, key: BriefKey, accept: boolean) =>
      w((tx) =>
        touchBrief(tx, ideaId, formatId, (b) => {
          const f = b.fields[key];
          if (!f?.suggestion) throw new Error('That suggestion is already handled.');
          return { ...b, fields: { ...b.fields, [key]: { ...f, text: accept ? f.suggestion.text : f.text, suggestion: undefined } } };
        }),
      ),
    pickHook: (ideaId: ID, formatId: ID, optionId: ID) =>
      w((tx) =>
        touchBrief(tx, ideaId, formatId, (b) => {
          const opt = b.hookOptions?.find((o) => o.id === optionId);
          if (!opt) throw new Error("Couldn't find that hook.");
          return { ...b, fields: { ...b.fields, hook: { text: opt.text, author: 'user', userEdited: true } } };
        }),
      ),
    toggleBriefItem: (ideaId: ID, list: 'learnFrom' | 'needs', itemId: ID) =>
      w((tx) => touch(tx, ideaId, (i) => ({ ...i, brief: { ...i.brief, [list]: i.brief[list].map((x) => (x.id === itemId ? { ...x, done: !x.done } : x)) } }))),

    /** One format of the idea into the draft plan (or a new draft for the next week with room). */
    addIdeaToPlan: (ideaId: ID, formatId: ID): ID =>
      w((tx) => {
        const idea = tx.must('ideas', ideaId);
        const f = formatOf(idea, formatId);
        if (!f) throw new Error("Couldn't find that format.");
        if (formatState(tx.db, f).kind !== 'bank') throw new Error('That format is already planned or on the board.');
        const draft = Object.values(tx.db.plans).filter((p) => p.status === 'draft').pop();
        const weekStart = draft?.weekStart ?? planWeek(tx.db, MOCK_TODAY).weekStart;
        // The user chose this, so it goes in even if the week runs over; the meter shows it.
        const proposal = proposePlan({ weekStart, ideas: [toPlanIdea(idea, f)], taken: draft?.slots ?? [], ignoreCapacity: true }, tx.db, MOCK_TODAY);
        const slot = proposal.slots[0];
        if (!slot) throw new Error("Couldn't find a day for it.");
        const planId = draft?.id ?? newId('plan');
        const notes = draft ? draft.notes : proposePlan({ weekStart, ideas: [] }, tx.db, MOCK_TODAY).weekNotes;
        tx.put('plans', planId, { id: planId, status: 'draft', weekStart, version: draft?.version ?? 1, slots: [...(draft?.slots ?? []), { ...slot, id: newId('slot') }], notes });
        return planId;
      }),
  };
}
