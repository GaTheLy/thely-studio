import { describe, expect, test } from 'vitest';
import { createMockApi } from '.';
import type { DbEvent } from '../types';
import { createAgent } from './agent';
import { MOCK_TODAY } from './clock';
import { parseAdd } from './intents';
import { createStore } from './store';

const fast = () => createMockApi({ latency: [0, 0], agentDelay: [0, 0] });
const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const lastMsg = async (api: ReturnType<typeof fast>) => (await api.getThread('ideas')).at(-1);
const draft = async (api: ReturnType<typeof fast>) => Object.values((await api.getSnapshot()).plans).find((p) => p.status === 'draft');

test('parseAdd reads what to add', () => {
  expect(parseAdd('Add a desk tour video too')).toEqual({ title: 'Desk tour', format: 'long-video' });
  expect(parseAdd('also add an article on cable trays')).toEqual({ title: 'On cable trays', format: 'article' });
  expect(parseAdd('what should I post?')).toBeNull();
});

describe('research', () => {
  test('shows progress, then saves a brief with a receipt', async () => {
    const api = fast();
    const events: DbEvent[] = [];
    api.subscribe((e) => events.push(e));
    await api.sendMessage('ideas', 'Research: what happens after a four-day week?');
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
    const run = agent.reply('ideas', 'Research: desks under $300');
    await settle(8);
    agent.stop('ideas');
    await run;
    expect(Object.values(store.read().finds).some((f) => f.kind === 'brief')).toBe(false);
    expect(Object.values(store.read().messages).at(-1)?.text).toMatch(/^Stopped after \d+ pages\. Nothing was saved\.$/);
  });
});

describe('planning', () => {
  test('plans the week after the full one and says why', async () => {
    const api = fast();
    await api.sendMessage('ideas', 'What should I post next week?');
    await settle();
    const text = (await lastMsg(api))?.text ?? '';
    expect(text).toContain('The week of Mon 14 Dec is already full (24 h planned of your 17), so this is for the week of Mon 21 Dec.');
    expect(text).toContain('4 pieces and 7 posts, 11 h of the 12 h you have left.');
    expect(text).toContain("Fri 25 kept free, it's a day off.");
    expect((await draft(api))?.slots).toHaveLength(4);
  });

  test('an add that overloads the week changes nothing until the user picks', async () => {
    const api = fast();
    await api.sendMessage('ideas', 'Plan next week');
    await settle();
    await api.sendMessage('ideas', 'Add a desk tour video too');
    await settle();
    const msg = await lastMsg(api);
    expect(msg?.text).toContain('"Desk tour" would add 4 h this week. That makes 15 h planned of 12 h, 3 h over. I haven\'t added it.');
    expect(msg?.choice?.options.map((o) => o.id)).toEqual(['swap', 'anyway']);
    expect((await draft(api))?.slots).toHaveLength(4);

    await api.chooseOption(msg?.id ?? '', 'anyway');
    await settle();
    const after = await draft(api);
    expect(after?.slots).toHaveLength(5);
    expect(after?.version).toBe(2);
    const reply = await lastMsg(api);
    expect(reply?.text).toContain('Added "Desk tour" anyway');
    await expect(api.chooseOption(msg?.id ?? '', 'anyway')).rejects.toThrow('That choice is already made.');

    await api.undoChange(reply?.changeIds[0] ?? '');
    expect((await draft(api))?.slots).toHaveLength(4);
  });

  test('Talk about this only says what CDE has', async () => {
    const api = fast();
    await api.sendMessage('ideas', 'Tell me about "People who tried a four-day week, and what changed"');
    await settle();
    const text = (await lastMsg(api))?.text ?? '';
    expect(text).toContain('It came from r/WorkFromHome.');
    expect(text).toContain('400 upvotes in a day');
    expect(text).toContain("I only have the headline and that");
  });

  test('hand edits redo the work days and never create receipts', async () => {
    const api = fast();
    await api.sendMessage('ideas', 'Plan next week');
    await settle();
    const plan = await draft(api);
    const long = plan?.slots.find((s) => s.format === 'long-video');
    const changes = Object.keys((await api.getSnapshot()).changes).length;
    await api.updatePlanSlot(plan?.id ?? '', long?.id ?? '', { publishDate: '2027-01-08' });
    const moved = (await draft(api))?.slots.find((s) => s.id === long?.id);
    expect(moved?.work.at(-1)).toMatchObject({ kind: 'export-due', date: '2027-01-07' });
    expect(moved?.hoursThisWeek).toBe(0);
    const id = await api.addPlanSlot(plan?.id ?? '', { title: 'Cable trays', format: 'article' });
    await api.removePlanSlot(plan?.id ?? '', long?.id ?? '');
    const slots = (await draft(api))?.slots ?? [];
    expect(slots.map((s) => s.id)).toContain(id);
    expect(slots.some((s) => s.id === long?.id)).toBe(false);
    await api.reorderPlanSlots(plan?.id ?? '', [...slots.map((s) => s.id)].reverse());
    expect((await draft(api))?.slots[0]?.id).toBe(id);
    expect(Object.keys((await api.getSnapshot()).changes)).toHaveLength(changes);
  });
});
