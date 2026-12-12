import { expect, test } from 'vitest';
import { createMockApi } from '.';
import { briefProgress, ideaStatus } from '../../domain/ideas';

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
  expect(briefProgress(idea)).toEqual({ done: 5, total: 5 });
  expect(idea.brief.hookOptions).toHaveLength(3);
  expect(idea.brief.learnFrom).toHaveLength(3);
  expect(idea.brief.sources.length).toBeGreaterThanOrEqual(5);
  expect(ideaStatus(idea, db)).toBe('developing');
  expect(idea.brief.fields.caption?.text).toContain('[One line on what you found.]');
  const tools = (await api.getThread(t)).flatMap((m) => m.changeIds.map((id) => db.changes[id]?.tool));
  expect(tools).toEqual(['research_topic', 'write_brief', 'propose_variations', 'write_brief', 'write_brief']);
});

test('the agent only suggests on a brief field the user edited', async () => {
  const api = fast();
  await api.sendMessage('idea:idea-desk-300', 'Give me three hooks');
  await settle();
  const hook = (await api.getSnapshot()).ideas['idea-desk-300']?.brief.fields.hook;
  expect(hook?.text).toBe('My whole desk cost less than one nice chair. Here is how it does not look cheap.');
  expect(hook?.suggestion?.text).toContain("I tried it so you don't have to");
  await api.resolveBriefSuggestion('idea-desk-300', 'hook', false);
  expect((await api.getSnapshot()).ideas['idea-desk-300']?.brief.fields.hook?.suggestion).toBeUndefined();
});

test('a plan from ideas approves into pieces started from their briefs, with prep tasks; Undo removes it all', async () => {
  const api = fast();
  await api.sendMessage('ideas', 'Plan next week');
  await settle();
  let db = await api.getSnapshot();
  const plan = Object.values(db.plans).find((p) => p.status === 'draft');
  expect(plan?.slots.map((s) => s.ideaId)).toEqual(['idea-four-day', 'idea-calendar-article', 'idea-desk-300', 'idea-calendar-video']);
  expect(ideaStatus(db.ideas['idea-desk-300'] ?? ({} as never), db)).toBe('planned');

  const change = await api.approvePlan(plan?.id ?? '');
  db = await api.getSnapshot();
  const desk = Object.values(db.pieces).find((p) => p.ideaId === 'idea-desk-300');
  expect(desk).toBeDefined();
  expect(db.ideas['idea-desk-300']?.pieceId).toBe(desk?.id);
  const script = db.scripts[desk?.id ?? '']?.blocks ?? [];
  expect(script[0]).toMatchObject({ section: 'Hook' });
  expect(script[1]?.audio).toContain('My whole desk cost less than one nice chair');
  expect(script.every((b) => b.author === 'agent' && !b.userEdited)).toBe(true);
  const tasks = Object.values(db.tasks).filter((t) => t.pieceId === desk?.id).map((t) => t.title);
  expect(tasks).toEqual(['Read: Wirecutter: the best cheap office chairs', 'Shoot six photos from the same angle at the same time of day']);

  await api.undoChange(change.id);
  db = await api.getSnapshot();
  expect(Object.values(db.pieces).some((p) => p.ideaId)).toBe(false);
  expect(db.ideas['idea-desk-300']?.pieceId).toBeUndefined();
  expect(Object.values(db.tasks).some((t) => t.title.startsWith('Read: Wirecutter'))).toBe(false);
});

test('Add to plan starts a draft when there is none, without a receipt', async () => {
  const api = fast();
  const before = Object.keys((await api.getSnapshot()).changes).length;
  const planId = await api.addIdeaToPlan('idea-monitor-arm');
  const db = await api.getSnapshot();
  expect(db.plans[planId]?.slots.map((s) => s.ideaId)).toEqual(['idea-monitor-arm']);
  // Its work fills Wed 23 and Thu 24, so Thursday (the desk pillar's day) is taken; the next free day is Sat 26.
  expect(db.plans[planId]?.slots[0]?.publishDate).toBe('2026-12-26');
  expect(Object.keys(db.changes)).toHaveLength(before);
});
