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
  const t = 'idea:idea-calendar-article';
  await api.sendMessage(t, 'Research this');
  await settle();
  await api.sendMessage(t, 'Give me three hooks');
  await settle();
  const db = await api.getSnapshot();
  const idea = db.ideas['idea-calendar-article'];
  expect(idea?.brief.learnFrom).toHaveLength(3);
  expect(idea?.brief.sources.length).toBeGreaterThanOrEqual(5);
  const thread = await api.getThread(t);
  expect(thread.flatMap((m) => m.changeIds.map((id) => db.changes[id]?.tool))).toEqual(['research_topic', 'write_brief']);
  expect(thread.at(-1)?.text).toContain('written on the piece');
});

test('Make it turns one idea into two pieces with dated posts, work days and prep once; Undo removes them', async () => {
  const api = fast();
  const ids = await api.makeIt({ ideaId: 'idea-desk-300', pieces: [
    { format: 'carousel', platforms: ['instagram', 'linkedin'], publishDate: '2026-12-13' },
    { format: 'short', platforms: ['tiktok', 'reels', 'shorts'], publishDate: '2026-12-26' },
  ] });
  let db = await api.getSnapshot();
  expect(ids.map((id) => [db.pieces[id]?.format, db.pieces[id]?.stage, db.pieces[id]?.ideaId])).toEqual([['carousel', 'queued', 'idea-desk-300'], ['short', 'queued', 'idea-desk-300']]);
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
  await expect(api.removePieces(['piece-desk-tour'])).rejects.toThrow('already out');
});

test('an idea is removed only while nothing is made from it, and comes back with restore', async () => {
  const api = fast();
  const rows = await api.removeIdea('idea-phone-room');
  expect((await api.getSnapshot()).ideas['idea-phone-room']).toBeUndefined();
  await api.restoreRows(rows);
  expect((await api.getSnapshot()).ideas['idea-phone-room']?.title).toBe('Phone in another room: what 30 days did to my focus');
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
