import { expect, test } from 'vitest';
import { createMockApi } from '.';
import { briefProgress, formatState, inPlan } from '../../domain/ideas';

const fast = () => createMockApi({ latency: [0, 0], agentDelay: [0, 0] });
const settle = () => new Promise((r) => setTimeout(r, 30));

test('asking for ideas makes a list from fresh finds, with a receipt', async () => {
  const api = fast();
  await api.sendMessage('ideas', "Give me ideas from this morning's finds");
  await settle();
  const db = await api.getSnapshot();
  const list = Object.values(db.ideaLists).find((l) => l.name === 'Ideas from this morning');
  const made = Object.values(db.ideas).filter((i) => list && i.listIds.includes(list.id));
  expect(made).toHaveLength(5);
  expect(made.every((i) => i.whyNow?.findIds.length === 1 && i.pillarId)).toBe(true);
  const msg = (await api.getThread('ideas')).at(-1);
  expect(db.changes[msg?.changeIds[0] ?? '']?.tool).toBe('suggest_ideas');
});

test('one idea goes from New to a full brief through its own thread', async () => {
  const api = fast();
  const t = 'idea:idea-calendar-article';
  for (const ask of ['Research this', 'Give me three hooks', 'Write the main content', 'Draft the caption']) {
    await api.sendMessage(t, ask);
    await settle();
  }
  const db = await api.getSnapshot();
  const idea = db.ideas['idea-calendar-article'];
  if (!idea) throw new Error('missing idea');
  const article = idea.formats[0];
  if (!article) throw new Error('missing format');
  expect(briefProgress(article)).toEqual({ done: 5, total: 5 });
  expect(article.brief.hookOptions).toHaveLength(3);
  expect(idea.brief.learnFrom).toHaveLength(3);
  expect(idea.brief.sources.length).toBeGreaterThanOrEqual(5);
  expect(article.brief.fields.caption?.text).toContain('[One line on what you found.]');
  const tools = (await api.getThread(t)).flatMap((m) => m.changeIds.map((id) => db.changes[id]?.tool));
  expect(tools).toEqual(['research_topic', 'write_brief', 'propose_variations', 'write_brief', 'write_brief']);
});

test('the agent only suggests on a brief field the user edited', async () => {
  const api = fast();
  const carousel = (db: Awaited<ReturnType<typeof api.getSnapshot>>) => db.ideas['idea-desk-300']?.formats.find((f) => f.id === 'fmt-desk-300-carousel');
  await api.sendMessage('idea:idea-desk-300:fmt-desk-300-carousel', 'Give me three hooks');
  await settle();
  const hook = carousel(await api.getSnapshot())?.brief.fields.hook;
  expect(hook?.text).toBe('My whole desk cost less than one nice chair. Here is how it does not look cheap.');
  expect(hook?.suggestion?.text).toContain("I tried it so you don't have to");
  await api.resolveBriefSuggestion('idea-desk-300', 'fmt-desk-300-carousel', 'hook', false);
  expect(carousel(await api.getSnapshot())?.brief.fields.hook?.suggestion).toBeUndefined();
  // The conversation is the idea's, whichever format asked.
  expect((await api.getThread('idea:idea-desk-300')).length).toBeGreaterThan(0);
});

test('a plan from ideas approves into pieces started from their briefs, with prep tasks; Undo removes it all', async () => {
  const api = fast();
  await api.sendMessage('ideas', 'Plan next week');
  await settle();
  let db = await api.getSnapshot();
  const plan = Object.values(db.plans).find((p) => p.status === 'draft');
  expect(plan?.slots.map((s) => s.ideaFormatId)).toEqual(['fmt-four-day-short', 'fmt-calendar-article', 'fmt-desk-300-carousel', 'fmt-calendar-video']);
  // The desk idea's carousel is planned; its short didn't fit this week, so it stays in the bank.
  const deskIdea = db.ideas['idea-desk-300'];
  if (!deskIdea) throw new Error('missing idea');
  expect(deskIdea.formats.map((f) => formatState(db, f).kind)).toEqual(['plan', 'bank']);
  expect(inPlan(deskIdea, db)).toBe(false);

  const change = await api.approvePlan(plan?.id ?? '');
  db = await api.getSnapshot();
  const desk = Object.values(db.pieces).find((p) => p.ideaFormatId === 'fmt-desk-300-carousel');
  expect(desk?.ideaId).toBe('idea-desk-300');
  expect(db.ideas['idea-desk-300']?.formats[0]?.pieceId).toBe(desk?.id);
  const script = db.scripts[desk?.id ?? '']?.blocks ?? [];
  expect(script[0]).toMatchObject({ section: 'Hook' });
  // The hook was typed by the user in the brief, so it stays theirs; the agent's lines it can still refine.
  expect(script[1]).toMatchObject({ audio: expect.stringContaining('My whole desk cost less than one nice chair'), userEdited: true });
  expect(script.filter((b) => !b.section && b !== script[1]).every((b) => b.author === 'agent' && !b.userEdited)).toBe(true);
  const tasks = Object.values(db.tasks).filter((t) => t.pieceId === desk?.id).map((t) => t.title);
  expect(tasks).toEqual(['Read: Wirecutter: the best cheap office chairs', 'Shoot six photos from the same angle at the same time of day']);

  await api.undoChange(change.id);
  db = await api.getSnapshot();
  expect(Object.values(db.pieces).some((p) => p.planId === plan?.id)).toBe(false);
  expect(db.ideas['idea-desk-300']?.formats.some((f) => f.pieceId)).toBe(false);
  expect(Object.values(db.tasks).some((t) => t.title.startsWith('Read: Wirecutter'))).toBe(false);
});

test('Add to plan starts a draft when there is none, without a receipt', async () => {
  const api = fast();
  const before = Object.keys((await api.getSnapshot()).changes).length;
  const planId = await api.addIdeaToPlan('idea-monitor-arm', 'fmt-monitor-arm');
  const db = await api.getSnapshot();
  expect(db.plans[planId]?.slots.map((s) => s.ideaId)).toEqual(['idea-monitor-arm']);
  // Its work fills Wed 23 and Thu 24, so Thursday (the desk pillar's day) is taken; the next free day is Sat 26.
  expect(db.plans[planId]?.slots[0]?.publishDate).toBe('2026-12-26');
  expect(Object.keys(db.changes)).toHaveLength(before);
});

test('two formats of one idea become two pieces; reading and needs come once, with the first', async () => {
  const api = fast();
  const p1 = await api.addIdeaToPlan('idea-desk-300', 'fmt-desk-300-carousel');
  await api.addIdeaToPlan('idea-desk-300', 'fmt-desk-300-short');
  await api.approvePlan(p1);
  const db = await api.getSnapshot();
  const pieces = Object.values(db.pieces).filter((p) => p.ideaId === 'idea-desk-300');
  expect(pieces.map((p) => p.format).sort()).toEqual(['carousel', 'short']);
  const prep = Object.values(db.tasks).filter((t) => pieces.some((p) => p.id === t.pieceId) && t.title.startsWith('Read:'));
  expect(prep).toHaveLength(1);
  expect(db.ideas['idea-desk-300']?.formats.every((f) => f.pieceId && f.startedAt)).toBe(true);
});

test('a new piece from the board belongs to an idea: one you pick, or a new one', async () => {
  const api = fast();
  const fromIdea = await api.createPiece({ title: '', format: 'carousel', ideaId: 'idea-desk-300', ideaFormatId: 'fmt-desk-300-carousel' });
  const fresh = await api.createPiece({ title: 'Cooking for one', format: 'short' });
  const db = await api.getSnapshot();
  const a = db.pieces[fromIdea];
  expect([a?.title, a?.ideaFormatId]).toEqual(["A desk under $300 that doesn't look cheap", 'fmt-desk-300-carousel']);
  expect(db.scripts[fromIdea]?.blocks.some((b) => b.audio.includes('My whole desk'))).toBe(true);
  const b = db.pieces[fresh];
  const idea = b?.ideaId ? db.ideas[b.ideaId] : undefined;
  expect([idea?.title, idea?.formats.map((f) => [f.format, f.pieceId])]).toEqual(['Cooking for one', [['short', fresh]]]);
  // Every piece in the seed belongs to an idea too.
  expect(Object.values(db.pieces).every((p) => p.ideaId && db.ideas[p.ideaId])).toBe(true);
});
