import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSqliteStore } from './db/sqliteStore';
import { runNamedTool } from './httpTools';
import { createCdeService, type CdeService } from './service';

let service: CdeService;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 2, 10, 14, 5));
});
afterEach(() => {
  service.close();
  vi.useRealTimers();
});

it("saves the creator's work with the real date and time", async () => {
  service = createCdeService({ initial: 'empty' });
  const { api, store } = service;
  const now = '2027-03-10T14:05';

  const ideaId = await api.createIdea({ title: 'Bread' });
  const listId = await api.createList('Later');
  const findId = await api.saveFind({ url: 'https://example.com/a' });
  const [pieceId = ''] = await api.makeIt({ ideaId, pieces: [{ format: 'short', platforms: ['tiktok'], publishDate: '2027-03-20' }] });
  const output = Object.values(store.read().outputs).find((o) => o.pieceId === pieceId);
  if (!output) throw new Error('Make it made no post');

  const line = 'I burned eleven loaves before this one finally worked for me.';
  await api.moveStage(pieceId, 'writing');
  runNamedTool(store, 'create_content', { pieceId, blocks: [{ audio: 'Here are some tips for baking better bread at home.' }] });
  const block = store.read().scripts[pieceId]?.blocks.find((b) => b.audio);
  await api.updateScriptBlock(pieceId, block?.id ?? '', { audio: line });
  await api.markPosted(output.id);
  await api.enterResult({ outputId: output.id, enteredAt: '', views: 10 });
  const version = store.read().scripts[pieceId]?.versions?.[0]?.version;
  if (version !== undefined) await api.restoreVersion(pieceId, version);
  const { change } = runNamedTool(store, 'research_topic', { question: 'Flour', findings: ['x'], sources: ['y'] });
  runNamedTool(store, 'suggest_ideas', { title: 'Rye' });

  const db = store.read();
  expect(db.ideas[ideaId]?.createdAt).toBe(now);
  expect(db.ideaLists[listId]?.createdAt).toBe(now);
  expect(db.finds[findId]?.savedAt).toBe(now);
  expect(db.outputs[output.id]?.postedAt).toBe(now);
  expect(db.results[output.id]?.enteredAt).toBe(now);
  expect(change?.at).toBe(now);
  // Nothing anywhere in a real workspace may carry the demo's day.
  expect(Object.keys(db.voiceExamples)).not.toHaveLength(0);
  expect(JSON.stringify(db)).not.toContain('2026-12-12');
});

it('plans from the current day when the app stays open overnight', async () => {
  service = createCdeService({ initial: 'empty' });
  const { api, store } = service;
  const ideaId = await api.createIdea({ title: 'Bread' });
  vi.setSystemTime(new Date(2027, 2, 18, 9, 0));
  await api.makeIt({ ideaId, pieces: [{ format: 'short', platforms: ['tiktok'], publishDate: '2027-03-20' }] });
  const days = Object.values(store.read().blocks).map((b) => b.date);
  expect(days.length).toBeGreaterThan(0);
  expect(days.every((d) => d > '2027-03-18')).toBe(true);
});

it('keeps the demo on its own fixed day', () => {
  service = createCdeService({ initial: 'empty' });
  const demo = createSqliteStore(':memory:', 'seed');
  expect(demo.now()).toBe('2026-12-12T14:05');
  demo.close();
});
