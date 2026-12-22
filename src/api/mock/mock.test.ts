import { describe, expect, test } from 'vitest';
import { boardColumns } from '../../domain/board';
import { createMockApi } from '.';
import { MOCK_TODAY } from './clock';
import { proposePlan } from '../../domain/planner';
import { WEEK_IDEAS } from './planIdeas';
import { seedDb } from './seed';
import { createStore } from './store';
import { DayOffError, makePiecesTool, reschedule, resolveSlip } from './tools';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const fast = () => createMockApi({ storage: memory(), latency: [0, 0], agentDelay: [0, 0] });

describe('seed', () => {
  test('matches the planned demo studio', async () => {
    const db = await fast().getSnapshot();
    const board = Object.values(boardColumns(Object.values(db.pieces), Object.values(db.outputs), MOCK_TODAY)).flat();
    expect(board).toHaveLength(11);
    expect(Object.values(db.finds).filter((f) => f.kind === 'find')).toHaveLength(58);
    expect(Object.values(db.finds).filter((f) => f.savedAt.startsWith(MOCK_TODAY))).toHaveLength(21);
    expect(Object.values(db.changes).filter((c) => c.at.startsWith(MOCK_TODAY))).toHaveLength(3);
    expect(Object.values(db.shots).filter((s) => s.pieceId === 'piece-dot-product')).toHaveLength(9);
  });
});

test('saved data from before ideas lost their formats is replaced by the seed', async () => {
  // Node has no localStorage, so this goes through the same load path with storage in memory:
  // an old save under the old key, and the old shape saved under the new key while the app was changing.
  const seed = seedDb();
  const v8 = { meta: { version: 8 }, plans: {}, ideas: { x: { formats: [] } } };
  const oldShape = { ...seed, plans: {}, ideas: Object.fromEntries(Object.values(seed.ideas).map((i) => [i.id, { ...i, notes: undefined, formats: [] }])) };
  // v10 changed an idea's research to "before you make it" and sources; a v10 save in the v9 shape is replaced too.
  const v9Research = { ...seed, ideas: Object.fromEntries(Object.values(seed.ideas).map((i) => [i.id, { ...i, brief: { sources: [], learnFrom: [], needs: [], sequels: [] } }])) };
  for (const [key, data] of [['cde.db.v8', v8], ['cde.db.v10', oldShape], ['cde.db.v10', v9Research]] as const) {
    const storage = memory();
    storage.setItem(key, JSON.stringify(data));
    const db = await createMockApi({ storage, latency: [0, 0], agentDelay: [0, 0] }).getSnapshot();
    expect(db.ideas['idea-eigenvectors']?.notes).toBeTypeOf('string');
    expect(db.ideas['idea-eigenvectors']?.brief.prep.length).toBeGreaterThan(0);
    expect('plans' in db).toBe(false);
  }
});

describe('writes and undo', () => {
  test('user writes create no receipts', async () => {
    const api = fast();
    const before = Object.keys((await api.getSnapshot()).changes).length;
    await api.updatePiece('piece-three-questions', { title: 'My three-questions rule' });
    await api.updateScriptBlock('piece-ai-tutors', 'sb-nt-07', { audio: 'Edited by hand.' });
    const db = await api.getSnapshot();
    expect(Object.keys(db.changes)).toHaveLength(before);
    expect(db.pieces['piece-three-questions']?.title).toBe('My three-questions rule');
    expect(db.scripts['piece-ai-tutors']?.blocks.find((b) => b.id === 'sb-nt-07')).toMatchObject({ userEdited: true, author: 'user' });
  });

  test('undo restores the reschedule exactly', async () => {
    const api = fast();
    await api.undoChange('ch-mr-reschedule');
    const db = await api.getSnapshot();
    expect(db.outputs['out-mr-youtube']?.scheduledAt).toBe('2026-12-17T19:00');
    expect(db.pieces['piece-backprop']?.targetDate).toBe('2026-12-17');
    expect(db.changes['ch-mr-reschedule']?.undone).toBe(true);
  });

  test("undo on a demo receipt refuses once the user has moved the post by hand", async () => {
    const api = fast();
    await api.updateOutput('out-mr-youtube', { scheduledAt: '2026-12-19T19:00' });
    await expect(api.undoChange('ch-mr-reschedule')).rejects.toThrow("You've changed this since");
    expect((await api.getSnapshot()).outputs['out-mr-youtube']?.scheduledAt).toBe('2026-12-19T19:00');
  });

  test('undo refuses while a later change touched the same thing', async () => {
    const api = fast();
    await expect(api.undoChange('ch-mr-teaser')).rejects.toThrow('Undo that one first: Teaser says "out Friday" until the video is out.');
    await api.undoChange('ch-mr-teaser-draft');
    await api.undoChange('ch-mr-teaser');
    const db = await api.getSnapshot();
    expect(db.outputs['out-mr-teaser']).toBeUndefined();
    expect(db.tasks['task-mr-link']).toBeUndefined();
  });

  test('a failed write puts everything back', () => {
    const store = createStore();
    expect(() =>
      store.write((tx) => {
        tx.update('pieces', 'piece-three-questions', { title: 'Half done' });
        tx.update('pieces', 'piece-missing', { title: 'x' });
      }),
    ).toThrow();
    expect(store.read().pieces['piece-three-questions']?.title).toBe('My three-question rule for AI papers');
  });

  test('persists to storage and resets', async () => {
    const storage = memory();
    const a = createMockApi({ storage, latency: [0, 0] });
    await a.moveStage('piece-three-questions', 'writing');
    const b = createMockApi({ storage, latency: [0, 0] });
    expect((await b.getSnapshot()).pieces['piece-three-questions']?.stage).toBe('writing');
    await b.resetDemo('empty');
    expect(Object.keys((await b.getSnapshot()).pieces)).toHaveLength(0);
    await b.resetDemo('seed');
    expect((await b.getSnapshot()).pieces['piece-three-questions']?.stage).toBe('queued');
  });

  test('every event reaches subscribers', async () => {
    const api = fast();
    let n = 0;
    const off = api.subscribe(() => n++);
    await api.toggleTask('task-mr-link');
    off();
    await api.toggleTask('task-mr-link');
    expect(n).toBe(1);
  });
});

describe('agent tools', () => {
  test('make_pieces makes the week\'s 4 pieces and 7 posts, nothing on days off, all undoable', () => {
    const store = createStore();
    const db = store.read();
    const ideaOf = (title: string) => Object.values(db.ideas).find((i) => i.title === title)?.id ?? '';
    const rows = proposePlan({ weekStart: '2026-12-21', ideas: WEEK_IDEAS }, db, MOCK_TODAY).slots.map((s) => ({ ...s, ideaId: ideaOf(s.title) }));
    const before = Object.keys(db.pieces).length;
    const { ids, change } = makePiecesTool(store, rows, { summary: 'Made 4 pieces, 7 posts', detail: 'Week of Mon 21 Dec' });
    const after = store.read();
    expect(change.tool).toBe('make_pieces');
    const created = ids.map((id) => after.pieces[id]);
    expect(created.map((p) => [p?.stage, p?.createdBy, p?.ideaId])).toEqual(rows.map((r) => ['queued', 'agent', r.ideaId]));
    const outs = Object.values(after.outputs).filter((o) => ids.includes(o.pieceId));
    const blocks = Object.values(after.blocks).filter((b) => ids.includes(b.pieceId));
    expect(outs).toHaveLength(7);
    expect(blocks.length).toBeGreaterThan(0);
    const days = [...outs.map((o) => o.scheduledAt?.slice(0, 10)), ...blocks.map((b) => b.date)];
    expect(days).not.toContain('2026-12-25');
    expect(days).not.toContain('2026-12-31');

    store.undo(change.id);
    expect(Object.keys(store.read().pieces)).toHaveLength(before);
  });

  test('reschedule refuses a day off unless told', () => {
    const store = createStore();
    expect(() => reschedule(store, { kind: 'output', id: 'out-nt-youtube', to: '2026-12-25T19:00' })).toThrow(DayOffError);
    const c = reschedule(store, { kind: 'output', id: 'out-nt-youtube', to: '2026-12-23T19:00' });
    expect(c.detail).toBe('Tue 22 → Wed 23 Dec, 19:00');
    expect(store.read().pieces['piece-ai-tutors']?.targetDate).toBe('2026-12-23');
  });

  test('a slip changes nothing until an option is picked', () => {
    const store = createStore();
    const c = resolveSlip(store, 'task-mr-broll', 'move');
    const db = store.read();
    expect(db.outputs['out-mr-youtube']?.scheduledAt).toBe('2026-12-20T19:00');
    expect(db.outputs['out-mr-teaser']?.scheduledAt).toBe('2026-12-19T08:30');
    store.undo(c.id);
    expect(store.read().outputs['out-mr-youtube']?.scheduledAt).toBe('2026-12-18T19:00');
  });

  test('the agent replies honestly to what it cannot do yet', async () => {
    const api = fast();
    await api.sendMessage('board', 'Make me famous');
    await new Promise((r) => setTimeout(r, 10));
    const thread = await api.getThread('board');
    expect(thread.at(-1)).toMatchObject({ role: 'agent', text: expect.stringContaining('In the demo I can') });
  });
});

test('a work block can get a time on the week grid and lose it again on undo', async () => {
  const api = createMockApi({ storage: memory(), latency: [0, 0] });
  await api.moveBlock('wb-mr-edit-1', '2026-12-15', '10:00');
  expect((await api.getSnapshot()).blocks['wb-mr-edit-1']).toMatchObject({ date: '2026-12-15', time: '10:00' });
  await api.moveBlock('wb-mr-edit-1', '2026-12-14', null);
  const b = (await api.getSnapshot()).blocks['wb-mr-edit-1'];
  expect(b?.date).toBe('2026-12-14');
  expect(b?.time).toBeUndefined();
});

test('a second window sees a write after reload, and keeps its own last write', () => {
  const storage = memory();
  const mac = createStore(storage);
  const phone = createStore(storage);
  const base = Object.values(seedDb().ideas)[0];
  if (!base) throw new Error('no idea in seed');
  mac.write((tx) => tx.put('ideas', 'idea-x', { ...base, id: 'idea-x', title: 'From the Mac' }));
  let events = 0;
  phone.subscribe(() => events++);
  phone.reload();
  expect(phone.read().ideas['idea-x']?.title).toBe('From the Mac');
  expect(events).toBe(1);
  phone.write((tx) => tx.put('ideas', 'idea-y', { ...base, id: 'idea-y', title: 'From the phone' }));
  mac.reload();
  expect(Object.keys(mac.read().ideas)).toEqual(expect.arrayContaining(['idea-x', 'idea-y']));
});

test('two windows writing close together keep both writes, and either can undo the other', () => {
  const storage = memory();
  const mac = createStore(storage);
  const phone = createStore(storage);
  const base = Object.values(seedDb().ideas)[0];
  if (!base) throw new Error('no idea in seed');
  const { change } = mac.write((tx) => tx.put('ideas', 'idea-x', { ...base, id: 'idea-x', title: 'From the Mac' }), { tool: 'save_draft', summary: 'x', detail: 'x' });
  // No reload in between: the phone's write still starts from what the Mac saved.
  phone.write((tx) => tx.put('ideas', 'idea-y', { ...base, id: 'idea-y', title: 'From the phone' }));
  mac.reload();
  expect(Object.keys(mac.read().ideas)).toEqual(expect.arrayContaining(['idea-x', 'idea-y']));
  if (!change) throw new Error('no change');
  mac.write((tx) => tx.put('ideas', 'idea-z', { ...base, id: 'idea-z', title: 'Mac again' }));
  phone.undo(change.id);
  mac.reload();
  expect(mac.read().ideas['idea-x']).toBeUndefined();
  expect(Object.keys(mac.read().ideas)).toEqual(expect.arrayContaining(['idea-y', 'idea-z']));
});

test('agent actions wait for the Mac: while it sleeps they are refused with a way out', async () => {
  const api = fast();
  await api.setMacAsleep(true);
  const asleep = 'Your Mac is asleep. Wake it to do this.';
  await expect(api.resolveSlip('task-mr-broll', 'move')).rejects.toThrow(asleep);
  await expect(api.sendComment('piece-ai-tutors', 'sb-nt-04', 'cm-nt-1')).rejects.toThrow(asleep);
  await expect(api.chooseOption('any', 'make')).rejects.toThrow(asleep);
  const db = await api.getSnapshot();
  expect(db.outputs['out-mr-youtube']?.scheduledAt).toBe('2026-12-18T19:00');
  expect(db.scripts['piece-ai-tutors']?.blocks.find((b) => b.id === 'sb-nt-04')?.comments?.[0]?.sentToAgent).toBe(false);
  await api.setMacAsleep(false);
  await expect(api.resolveSlip('task-mr-broll', 'move')).resolves.toMatchObject({ tool: 'reschedule' });
});

test('messages left waiting when the app last closed are answered at start-up if the Mac is awake', async () => {
  const storage = memory();
  const db = seedDb();
  db.messages['m-wait'] = { id: 'm-wait', thread: 'board', role: 'user', text: 'Move the backprop explanation to Saturday', changeIds: [], at: '2026-12-12T09:00', waiting: true };
  storage.setItem('cde.db.v10', JSON.stringify(db));
  const api = createMockApi({ storage, latency: [0, 0], agentDelay: [0, 0] });
  await new Promise((r) => setTimeout(r, 20));
  const after = await api.getSnapshot();
  expect(after.messages['m-wait']?.waiting).toBeUndefined();
  expect(after.outputs['out-mr-youtube']?.scheduledAt).toBe('2026-12-19T19:00');
});
