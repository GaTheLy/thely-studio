import { describe, expect, test } from 'vitest';
import { createMockApi } from '.';
import type { DbEvent } from '../types';
import { createAgent } from './agent';
import { MOCK_TODAY } from './clock';
import { parseAdd, parseMake } from './intents';
import { createStore } from './store';

const fast = () => createMockApi({ latency: [0, 0], agentDelay: [0, 0] });
const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const lastMsg = async (api: ReturnType<typeof fast>) => (await api.getThread('ideas')).at(-1);

test('parseAdd reads what to add, and a day when one is named', () => {
  expect(parseAdd('Add a desk tour video too', MOCK_TODAY)).toEqual({ title: 'Desk tour', format: 'long-video' });
  expect(parseAdd('also add an article on cable trays', MOCK_TODAY)).toEqual({ title: 'On cable trays', format: 'article' });
  expect(parseAdd('Add a desk tour video on Wednesday', MOCK_TODAY)).toEqual({ title: 'Desk tour', format: 'long-video', day: '2026-12-16' });
  expect(parseAdd('Add an article on 5 habits', MOCK_TODAY)).toEqual({ title: 'On 5 habits', format: 'article' });
  expect(parseAdd('what should I post?', MOCK_TODAY)).toBeNull();
});

test('parseAdd needs a format, so a reply like "Add it anyway" is not a new idea', () => {
  expect(parseAdd('Add it anyway', MOCK_TODAY)).toBeNull();
  expect(parseAdd('add that too', MOCK_TODAY)).toBeNull();
  expect(parseAdd('Add a desk tour short', MOCK_TODAY)).toEqual({ title: 'Desk tour', format: 'short' });
});

test('parseMake reads which idea, as what, and when', () => {
  expect(parseMake('Make "Eigenvectors, explained" a short for Thursday', MOCK_TODAY)).toEqual({ title: 'Eigenvectors, explained', format: 'short', day: '2026-12-17' });
  expect(parseMake('make "Calendar apps" as an article', MOCK_TODAY)).toEqual({ title: 'Calendar apps', format: 'article' });
  expect(parseMake('Make "Calendar apps" better', MOCK_TODAY)).toBeNull();
});

describe('research', () => {
  test('shows progress, then saves a brief with a receipt', async () => {
    const api = fast();
    const events: DbEvent[] = [];
    api.subscribe((e) => events.push(e));
    await api.sendMessage('ideas', 'Research: what does an AI engineer do all week?');
    await settle();
    const progress = events.flatMap((e) => (e.type === 'progress' ? [e.progress] : []));
    expect(progress[0]?.sources.every((s) => !s.done)).toBe(true);
    expect(progress.at(-2)?.pagesRead).toBe(14);
    expect(progress.at(-1)).toBeNull();
    const msg = await lastMsg(api);
    expect(msg?.attachments?.[0]?.kind).toBe('brief');
    const db = await api.getSnapshot();
    const brief = db.finds[msg?.attachments?.[0]?.id ?? ''];
    expect(brief).toMatchObject({ kind: 'brief', sourceCount: 6 });
    expect(brief?.findings?.[0]?.sourceCount).toBe(4);
    expect(db.changes[msg?.changeIds[0] ?? '']?.tool).toBe('research_topic');
  });

  test('Stop saves nothing', async () => {
    const store = createStore();
    const agent = createAgent(store, { think: async () => undefined, chunk: async () => undefined, step: async () => void (await settle(5)), today: MOCK_TODAY });
    const run = agent.reply('ideas', 'Research: eigenvectors');
    await settle(8);
    agent.stop('ideas');
    await run;
    expect(Object.values(store.read().finds).some((f) => f.kind === 'brief')).toBe(false);
    expect(Object.values(store.read().messages).at(-1)?.text).toMatch(/^Stopped after \d+ pages\. Nothing was saved\.$/);
  });
});

describe('talking', () => {
  test('Talk about this only says what CDE has', async () => {
    const api = fast();
    await api.sendMessage('ideas', 'Tell me about "What does your week as an AI engineer really look like?"');
    await settle();
    const text = (await lastMsg(api))?.text ?? '';
    expect(text).toContain('It came from r/cscareerquestions.');
    expect(text).toContain('400 upvotes in a day');
    expect(text).toContain("I only have the headline and that");
  });
});
