import { expect, test } from 'vitest';
import { createMockApi } from '.';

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

test('an idea is researched in its own thread; the writing waits for the piece', async () => {
  const api = fast();
  const t = 'idea:idea-small-models';
  await api.sendMessage(t, 'Research this');
  await settle();
  await api.sendMessage(t, 'Give me three hooks');
  await settle();
  const db = await api.getSnapshot();
  const idea = db.ideas['idea-small-models'];
  expect(idea?.brief.prep.map((p) => p.text.startsWith('Read '))).toEqual([true, true, true]);
  expect(idea?.brief.sources.length).toBeGreaterThanOrEqual(5);
  const thread = await api.getThread(t);
  expect(thread.flatMap((m) => m.changeIds.map((id) => db.changes[id]?.tool))).toEqual(['research_topic', 'write_brief']);
  expect(thread.at(-1)?.text).toContain('written on the piece');
});

test('Make it turns one idea into two pieces with dated posts, work days and prep once; Undo removes them', async () => {
  const api = fast();
  const ids = await api.makeIt({ ideaId: 'idea-eigenvectors', pieces: [
    { format: 'carousel', platforms: ['instagram', 'linkedin'], publishDate: '2026-12-13' },
    { format: 'short', platforms: ['tiktok', 'reels', 'shorts'], publishDate: '2026-12-26' },
  ] });
  let db = await api.getSnapshot();
  expect(ids.map((id) => [db.pieces[id]?.format, db.pieces[id]?.stage, db.pieces[id]?.ideaId])).toEqual([['carousel', 'queued', 'idea-eigenvectors'], ['short', 'queued', 'idea-eigenvectors']]);
  expect(Object.values(db.outputs).filter((o) => ids.includes(o.pieceId)).map((o) => o.scheduledAt)).toEqual(['2026-12-13T12:00', '2026-12-13T08:30', '2026-12-26T12:00', '2026-12-26T12:00', '2026-12-26T18:00']);
  expect(Object.values(db.blocks).filter((b) => b.pieceId === ids[1]).map((b) => `${b.kind} ${b.date}`)).toEqual(['shoot 2026-12-23', 'edit 2026-12-24']);
  expect(Object.values(db.tasks).filter((t) => ids.includes(t.pieceId)).map((t) => t.pieceId)).toEqual([ids[0], ids[0]]);
  expect(ids.every((id) => db.scripts[id]?.blocks.length === 0)).toBe(true);
  expect(Object.values(db.changes).some((c) => c.target && ids.includes(c.target.id))).toBe(false);
  await api.removePieces(ids);
  db = await api.getSnapshot();
  expect(ids.some((id) => db.pieces[id] || Object.values(db.outputs).some((o) => o.pieceId === id) || Object.values(db.blocks).some((b) => b.pieceId === id) || Object.values(db.tasks).some((t) => t.pieceId === id))).toBe(false);
});

test('a piece with a post already out can\'t be removed', async () => {
  const api = fast();
  await expect(api.removePieces(['piece-formula-wall'])).rejects.toThrow('already out');
});

test('an idea is removed only while nothing is made from it, and comes back with restore', async () => {
  const api = fast();
  const rows = await api.removeIdea('idea-academy-prep');
  expect((await api.getSnapshot()).ideas['idea-academy-prep']).toBeUndefined();
  await api.restoreRows(rows);
  expect((await api.getSnapshot()).ideas['idea-academy-prep']?.title).toBe("How I'd prepare for the Apple Developer Academy");
  const made = Object.values((await api.getSnapshot()).pieces)[0]?.ideaId ?? '';
  await expect(api.removeIdea(made)).rejects.toThrow('already made');
});

test('every seed piece belongs to an idea, and ideas carry notes', async () => {
  const db = await fast().getSnapshot();
  expect(Object.values(db.pieces).every((p) => db.ideas[p.ideaId])).toBe(true);
  expect(Object.values(db.ideas).every((i) => typeof i.notes === 'string' && !('formats' in i))).toBe(true);
  expect('plans' in db).toBe(false);
});

test('a first draft on an empty piece is a starter script with a receipt; it never writes over lines', async () => {
  const api = fast();
  const ideaId = await api.createIdea({ title: 'Cooking for one' });
  const [id = ''] = await api.makeIt({ ideaId, pieces: [{ format: 'short', platforms: ['tiktok'], publishDate: '2026-12-26' }] });
  await api.sendMessage(`piece:${id}`, 'Write a first draft');
  await settle();
  const db = await api.getSnapshot();
  expect(db.scripts[id]?.blocks.filter((b) => b.section).map((b) => b.section)).toEqual(['Hook', 'What happened', 'Close']);
  expect(db.changes[(await api.getThread(`piece:${id}`)).at(-1)?.changeIds[0] ?? '']?.tool).toBe('save_draft');
  await api.sendMessage(`piece:${id}`, 'Write a first draft');
  await settle();
  expect((await api.getThread(`piece:${id}`)).at(-1)?.text).toContain("won't write over them");
});

test('Make it refuses a place the format can\'t go to', async () => {
  const api = fast();
  await expect(api.makeIt({ ideaId: 'idea-eigenvectors', pieces: [{ format: 'article', platforms: ['tiktok'], publishDate: '2026-12-26' }] })).rejects.toThrow("An article can't go to TikTok.");
  await expect(api.makeIt({ ideaId: 'idea-eigenvectors', pieces: [{ format: 'short', platforms: ['youtube'], publishDate: '2026-12-26' }] })).rejects.toThrow("A short can't go to YouTube.");
});

test('an agent change can\'t be undone once something it changed has been removed', async () => {
  const api = fast();
  await api.removePieces(['piece-backprop']);
  await expect(api.undoChange('ch-mr-reschedule')).rejects.toThrow("Something this changed has since been removed, so it can't be undone.");
  expect((await api.getSnapshot()).pieces['piece-backprop']).toBeUndefined();
});

test("an idea's receipt can't be undone once something was made from it", async () => {
  const api = fast();
  // The agent's own make: add an idea, then Make 1 on its card.
  await api.sendMessage('ideas', 'Add a desk tour carousel on Saturday 26 Dec');
  await settle();
  const m = (await api.getThread('ideas')).at(-1);
  if (m?.choice?.kind !== 'proposal') throw new Error('no proposal');
  const added = m.changeIds[0] ?? '';
  await api.chooseOption(m.id, 'make');
  await settle();
  await expect(api.undoChange(added)).rejects.toThrow("Something was made from this idea since, so it can't be undone.");
  const ideaId = m.choice.rows[0]?.ideaId ?? '';
  expect((await api.getSnapshot()).ideas[ideaId]?.title).toBe('Desk tour');

  // Made by hand, with the user's notes: refused, and the notes stay.
  await api.sendMessage('ideas', "Give me ideas from this morning's finds");
  await settle();
  const receipt = (await api.getThread('ideas')).at(-1)?.changeIds[0] ?? '';
  const db = await api.getSnapshot();
  const idea = db.changes[receipt]?.undo.flatMap((p) => (p.table === 'ideas' && p.before === null ? [db.ideas[p.id]] : []))[0];
  if (!idea) throw new Error('no idea');
  await api.updateIdea(idea.id, { notes: 'My angle' });
  await api.makeIt({ ideaId: idea.id, pieces: [{ format: 'carousel', platforms: ['instagram'], publishDate: '2026-12-27' }] });
  await expect(api.undoChange(receipt)).rejects.toThrow("Something was made from this idea since, so it can't be undone.");
  expect((await api.getSnapshot()).ideas[idea.id]?.notes).toBe('My angle');
});

// ---- The agent proposes, the user approves ----

const card = async (api: ReturnType<typeof fast>) => {
  const m = (await api.getThread('ideas')).at(-1);
  if (m?.choice?.kind !== 'proposal') throw new Error('no proposal');
  return { id: m.id, choice: m.choice };
};

test('Fill my week proposes ideas with nothing made yet and changes nothing', async () => {
  const api = fast();
  const before = await api.getSnapshot();
  await api.sendMessage('ideas', 'Fill my week');
  await settle();
  const { choice } = await card(api);
  expect(choice.weekStart).toBe('2026-12-21');
  expect(choice.rows.map((r) => [r.ideaId, r.format])).toEqual([['idea-engineer-week', 'short'], ['idea-small-models', 'article'], ['idea-eigenvectors', 'carousel'], ['idea-study-agent', 'long-video']]);
  expect(choice.rows.reduce((n, r) => n + r.platforms.length, 0)).toBe(7);
  const after = await api.getSnapshot();
  expect([Object.keys(after.pieces).length, Object.keys(after.changes).length]).toEqual([Object.keys(before.pieces).length, Object.keys(before.changes).length]);
});

test('Make 4: four pieces, seven posts, work days, nothing on 25 or 31 Dec; one receipt; Undo removes it all', async () => {
  const api = fast();
  await api.sendMessage('ideas', 'Plan next week');
  await settle();
  const { id } = await card(api);
  await api.chooseOption(id, 'make');
  await settle();
  let db = await api.getSnapshot();
  const made = Object.values(db.pieces).filter((p) => ['idea-engineer-week', 'idea-small-models', 'idea-eigenvectors', 'idea-study-agent'].includes(p.ideaId));
  expect(made).toHaveLength(4);
  expect(Object.values(db.outputs).filter((o) => made.some((p) => p.id === o.pieceId))).toHaveLength(7);
  const blocks = Object.values(db.blocks).filter((b) => made.some((p) => p.id === b.pieceId));
  expect(blocks.length).toBeGreaterThan(0);
  expect(blocks.some((b) => b.date === '2026-12-25' || b.date === '2026-12-31')).toBe(false);
  const receipt = (await api.getThread('ideas')).at(-1)?.changeIds[0] ?? '';
  expect(db.changes[receipt]?.tool).toBe('make_pieces');
  const tasks = Object.values(db.tasks).filter((t) => made.some((p) => p.id === t.pieceId));
  expect(tasks.length).toBeGreaterThan(0);
  await api.undoChange(receipt);
  db = await api.getSnapshot();
  const gone = new Set(made.map((p) => p.id));
  expect(Object.values(db.pieces).some((p) => gone.has(p.id))).toBe(false);
  // Everything made with them goes too: posts, work days, prep tasks and scripts.
  expect([db.outputs, db.blocks, db.tasks].flatMap((t) => Object.values(t)).some((r) => gone.has(r.pieceId))).toBe(false);
  expect(made.some((p) => db.scripts[p.id])).toBe(false);
});

test('a row changed by hand keeps its date and redoes its work; unticked rows are not made', async () => {
  const api = fast();
  await api.sendMessage('ideas', 'Fill my week');
  await settle();
  const { id } = await card(api);
  let { choice } = await card(api);
  const short = choice.rows[0];
  const video = choice.rows[3];
  if (!short || !video) throw new Error('rows');
  await api.updateProposalRow(id, short.id, { publishDate: '2026-12-27' });
  await api.updateProposalRow(id, video.id, { ticked: false });
  ({ choice } = await card(api));
  expect(choice.rows[0]?.publishDate).toBe('2026-12-27');
  expect(choice.rows[0]?.work.every((w) => w.date < '2026-12-27')).toBe(true);
  await api.chooseOption(id, 'make');
  await settle();
  const db = await api.getSnapshot();
  expect(Object.values(db.pieces).some((p) => p.ideaId === 'idea-study-agent')).toBe(false);
  expect(Object.values(db.pieces).find((p) => p.ideaId === 'idea-engineer-week')?.targetDate).toBe('2026-12-27');
});

test('a row whose idea was made by hand meanwhile is skipped and said so', async () => {
  const api = fast();
  await api.sendMessage('ideas', 'Fill my week');
  await settle();
  const { id } = await card(api);
  await api.makeIt({ ideaId: 'idea-eigenvectors', pieces: [{ format: 'short', platforms: ['tiktok'], publishDate: '2026-12-26' }] });
  await api.chooseOption(id, 'make');
  await settle();
  const db = await api.getSnapshot();
  expect(Object.values(db.pieces).filter((p) => p.ideaId === 'idea-eigenvectors')).toHaveLength(1);
  expect((await api.getThread('ideas')).at(-1)?.text).toContain('already made');
});

test('a proposal card takes only Make or Not now; anything else is refused and the card stays open', async () => {
  const api = fast();
  await api.sendMessage('ideas', 'Fill my week');
  await settle();
  const { id } = await card(api);
  const n = Object.keys((await api.getSnapshot()).pieces).length;
  await api.chooseOption(id, 'anyway');
  await settle();
  expect(Object.keys((await api.getSnapshot()).pieces)).toHaveLength(n);
  expect((await api.getThread('ideas')).find((m) => m.id === id)?.choice?.resolved).toBeUndefined();
  // One period, not two.
  expect((await api.getThread('ideas')).at(-1)?.text).toBe("That didn't work: That option isn't on the card. Nothing changed.");
});

test('nothing ticked: refused, nothing made', async () => {
  const api = fast();
  await api.sendMessage('ideas', 'Fill my week');
  await settle();
  const { id, choice } = await card(api);
  for (const r of choice.rows) await api.updateProposalRow(id, r.id, { ticked: false });
  const n = Object.keys((await api.getSnapshot()).pieces).length;
  await api.chooseOption(id, 'make');
  await settle();
  expect(Object.keys((await api.getSnapshot()).pieces)).toHaveLength(n);
  expect((await api.getThread('ideas')).at(-1)?.text).toContain('Tick at least one piece, or choose Not now.');
});

test('adding into a full week offers choices and changes nothing until one is picked', async () => {
  const api = fast();
  const n = Object.keys((await api.getSnapshot()).pieces).length;
  await api.sendMessage('ideas', 'Add a desk tour video on Wednesday');
  await settle();
  const m = (await api.getThread('ideas')).at(-1);
  if (m?.choice?.kind !== 'overload') throw new Error('no overload');
  expect(m.choice.options.map((o) => o.id)).toContain('anyway');
  expect(Object.keys((await api.getSnapshot()).pieces)).toHaveLength(n);
  await api.chooseOption(m.id, 'anyway');
  await settle();
  const db = await api.getSnapshot();
  expect(Object.values(db.pieces).find((p) => p.title === 'Desk tour')?.targetDate).toBe('2026-12-16');
});

test("the agent's numbers are the weeks the work lands in: a short for Mon 21 Dec fills the week before", async () => {
  const api = fast();
  await api.sendMessage('ideas', 'Add a desk tour short on Monday 21');
  await settle();
  const m = (await api.getThread('ideas')).at(-1);
  if (m?.choice?.kind !== 'overload') throw new Error('no overload');
  expect(m.choice.weeks).toEqual([{ weekStart: '2026-12-14', load: 27, weekly: 17 }]);
  expect(m.text).toContain('The week of Mon 14 Dec would have 27 h of your 17 h with it.');
});

test('a proposal row moved to a date too soon for its work is flagged', async () => {
  const api = fast();
  await api.sendMessage('ideas', 'Fill my week');
  await settle();
  const { id, choice } = await card(api);
  const short = choice.rows[0];
  if (!short) throw new Error('rows');
  await api.updateProposalRow(id, short.id, { publishDate: '2026-12-14' });
  const row = (await card(api)).choice.rows[0];
  expect([row?.tooSoon, row?.work.map((w) => w.kind)]).toEqual([true, ['edit']]);
});

const overload = async (api: ReturnType<typeof fast>) => {
  await api.sendMessage('ideas', 'Make "Eigenvectors, explained" a short for Thursday');
  await settle();
  const m = (await api.getThread('ideas')).at(-1);
  if (m?.choice?.kind !== 'overload') throw new Error('no overload');
  return m.id;
};

test('an overload whose idea was made by hand meanwhile makes nothing more, says so and closes', async () => {
  const api = fast();
  const id = await overload(api);
  await api.makeIt({ ideaId: 'idea-eigenvectors', pieces: [{ format: 'carousel', platforms: ['instagram'], publishDate: '2026-12-26' }] });
  await api.chooseOption(id, 'anyway');
  await settle();
  const db = await api.getSnapshot();
  expect(Object.values(db.pieces).filter((p) => p.ideaId === 'idea-eigenvectors')).toHaveLength(1);
  const thread = await api.getThread('ideas');
  expect(thread.at(-1)?.text).toContain(`"Eigenvectors, explained in six drawings" was already made, so I left it.`);
  // The card reads "Nothing was made.", not "You chose: Not now."
  expect(thread.find((m) => m.id === id)?.choice).toMatchObject({ resolved: 'dismissed', made: 0 });
});

test('an overload whose idea was removed meanwhile says so plainly and closes', async () => {
  const api = fast();
  const id = await overload(api);
  await api.removeIdea('idea-eigenvectors');
  await api.chooseOption(id, 'anyway');
  await settle();
  const thread = await api.getThread('ideas');
  expect(thread.at(-1)?.text).toContain('is no longer in your ideas, so I left it.');
  expect(thread.find((m) => m.id === id)?.choice?.resolved).toBe('dismissed');
});

test('research the agent added can be edited, added to and removed by hand', async () => {
  const api = fast();
  const idea = (await api.getSnapshot()).ideas['idea-eigenvectors'];
  if (!idea) throw new Error('idea');
  const first = idea.brief.prep[0];
  const source = idea.brief.sources[0];
  if (!first || !source) throw new Error('research');
  // Changes made from the same starting point all land: each applies to the research as it is now.
  await Promise.all([
    api.editResearch(idea.id, { list: 'prep', op: { kind: 'add', item: { id: 'p-mine', text: 'Borrow a tripod', done: false } } }),
    api.editResearch(idea.id, { list: 'prep', op: { kind: 'remove', id: first.id } }),
    api.editResearch(idea.id, { list: 'sources', op: { kind: 'edit', id: source.id, patch: { note: 'Mine now' } } }),
  ]);
  const after = (await api.getSnapshot()).ideas['idea-eigenvectors']?.brief;
  expect(after?.prep.map((p) => p.text)).toEqual([...idea.brief.prep.slice(1).map((p) => p.text), 'Borrow a tripod']);
  expect(after?.sources[0]?.note).toBe('Mine now');
});

test("lists: the user files ideas, makes lists and removes the agent's", async () => {
  const api = fast();
  const mine = await api.createList('Maybe in January');
  await api.setIdeaLists('idea-academy-prep', [mine]);
  const removed = await api.removeList('list-bangers');
  let db = await api.getSnapshot();
  expect(db.ideaLists['list-bangers']).toBeUndefined();
  expect(Object.values(db.ideas).some((i) => i.listIds.includes('list-bangers'))).toBe(false);
  expect(db.ideas['idea-academy-prep']?.listIds).toEqual([mine]);
  // An idea that was in the list is renamed, given notes and filed elsewhere before Undo.
  await api.updateIdea('idea-eigenvectors', { title: 'Eigenvectors, renamed', notes: 'My angle' });
  await api.setIdeaLists('idea-eigenvectors', [mine]);
  await api.restoreList(removed);
  db = await api.getSnapshot();
  // Undo puts the list back on it and keeps everything done since.
  expect(db.ideaLists['list-bangers']?.name).toBeDefined();
  expect(db.ideas['idea-eigenvectors']).toMatchObject({ title: 'Eigenvectors, renamed', notes: 'My angle', listIds: [mine, 'list-bangers'] });
  expect(db.ideas['idea-academy-prep']?.listIds).toEqual([mine]);
});

test("undoing the agent's ideas never throws away what you've written on them since", async () => {
  const api = fast();
  await api.sendMessage('ideas', "Give me ideas from this morning's finds");
  await settle();
  let db = await api.getSnapshot();
  const receipt = (await api.getThread('ideas')).at(-1)?.changeIds[0] ?? '';
  const made = Object.values(db.ideas).filter((i) => i.createdBy === 'agent' && db.changes[receipt]?.undo.some((p) => p.id === i.id));
  const mine = made[0];
  if (!mine) throw new Error('no ideas');
  await api.updateIdea(mine.id, { notes: 'My angle: the commute' });
  await expect(api.undoChange(receipt)).rejects.toThrow("You've changed this since");
  db = await api.getSnapshot();
  expect(db.ideas[mine.id]?.notes).toBe('My angle: the commute');
  expect(made.every((i) => db.ideas[i.id])).toBe(true);
});

test("the agent's ideas can be undone while you haven't touched them", async () => {
  const api = fast();
  await api.sendMessage('ideas', "Give me ideas from this morning's finds");
  await settle();
  const receipt = (await api.getThread('ideas')).at(-1)?.changeIds[0] ?? '';
  const ids = (await api.getSnapshot()).changes[receipt]?.undo.filter((p) => p.table === 'ideas').map((p) => p.id) ?? [];
  await api.undoChange(receipt);
  const db = await api.getSnapshot();
  expect(ids.length).toBeGreaterThan(0);
  expect(ids.some((id) => db.ideas[id])).toBe(false);
});

test('saving a proof-backed pitch populates brief.sources and whyNow', async () => {
  const api = fast();
  const id = await api.createIdea({
    title: 'My take on AI ai-tutors',
    notes: 'Focus on Bahasa Indonesia meeting accuracy',
    suggestedFormat: 'long-video',
    referenceUrl: 'https://www.youtube.com/watch?v=abc12345678',
    referenceSource: '@gadgetlab',
    referenceMetric: '420k views',
  });
  const db = await api.getSnapshot();
  const idea = db.ideas[id];
  expect(idea?.brief.sources).toHaveLength(1);
  expect(idea?.brief.sources[0]?.url).toBe('https://www.youtube.com/watch?v=abc12345678');
  expect(idea?.brief.sources[0]?.title).toBe('@gadgetlab');
  expect(idea?.brief.sources[0]?.note).toBe('420k views');
  expect(idea?.whyNow?.source).toBe('@gadgetlab · 420k views');
});
