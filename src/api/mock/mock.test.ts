import { describe, expect, test } from 'vitest';
import { boardColumns } from '../../domain/board';
import { createMockApi } from '.';
import { MOCK_TODAY } from './clock';
import { WEEK_IDEAS } from './planIdeas';
import { createStore } from './store';
import { DayOffError, proposePlanTool, queuePlan, reschedule, resolveSlip } from './tools';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const fast = () => createMockApi({ storage: memory(), latency: [0, 0], agentDelay: [0, 0] });

describe('seed', () => {
  test('matches docs/DOMAIN.md', async () => {
    const db = await fast().getSnapshot();
    const board = Object.values(boardColumns(Object.values(db.pieces), Object.values(db.outputs), MOCK_TODAY)).flat();
    expect(board).toHaveLength(11);
    expect(Object.values(db.finds).filter((f) => f.kind === 'find')).toHaveLength(58);
    expect(Object.values(db.finds).filter((f) => f.savedAt.startsWith(MOCK_TODAY))).toHaveLength(21);
    expect(Object.values(db.changes).filter((c) => c.at.startsWith(MOCK_TODAY))).toHaveLength(3);
    expect(Object.values(db.shots).filter((s) => s.pieceId === 'piece-shortcut')).toHaveLength(9);
  });
});

describe('writes and undo', () => {
  test('user writes create no receipts', async () => {
    const api = fast();
    const before = Object.keys((await api.getSnapshot()).changes).length;
    await api.updatePiece('piece-three-tab', { title: 'My three-tab rule' });
    await api.updateScriptBlock('piece-note-takers', 'sb-nt-07', { audio: 'Edited by hand.' });
    const db = await api.getSnapshot();
    expect(Object.keys(db.changes)).toHaveLength(before);
    expect(db.pieces['piece-three-tab']?.title).toBe('My three-tab rule');
    expect(db.scripts['piece-note-takers']?.blocks.find((b) => b.id === 'sb-nt-07')).toMatchObject({ userEdited: true, author: 'user' });
  });

  test('undo restores the reschedule exactly', async () => {
    const api = fast();
    await api.undoChange('ch-mr-reschedule');
    const db = await api.getSnapshot();
    expect(db.outputs['out-mr-youtube']?.scheduledAt).toBe('2026-12-17T19:00');
    expect(db.pieces['piece-morning-routine']?.targetDate).toBe('2026-12-17');
    expect(db.changes['ch-mr-reschedule']?.undone).toBe(true);
  });

  test('undo refuses while a later change touched the same thing', async () => {
    const api = fast();
    await expect(api.undoChange('ch-mr-teaser')).rejects.toThrow('Undo that one first: Teaser says "out Friday" until the video is live.');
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
        tx.update('pieces', 'piece-three-tab', { title: 'Half done' });
        tx.update('pieces', 'piece-missing', { title: 'x' });
      }),
    ).toThrow();
    expect(store.read().pieces['piece-three-tab']?.title).toBe('My three-tab browser rule');
  });

  test('persists to storage and resets', async () => {
    const storage = memory();
    const a = createMockApi({ storage, latency: [0, 0] });
    await a.moveStage('piece-three-tab', 'writing');
    const b = createMockApi({ storage, latency: [0, 0] });
    expect((await b.getSnapshot()).pieces['piece-three-tab']?.stage).toBe('writing');
    await b.resetDemo('empty');
    expect(Object.keys((await b.getSnapshot()).pieces)).toHaveLength(0);
    await b.resetDemo('seed');
    expect((await b.getSnapshot()).pieces['piece-three-tab']?.stage).toBe('queued');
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
  test('approving the plan queues 4 pieces and 7 posts, nothing on days off, all undoable', () => {
    const store = createStore();
    const { planId } = proposePlanTool(store, { weekStart: '2026-12-21', ideas: WEEK_IDEAS });
    const before = Object.keys(store.read().pieces).length;
    const change = queuePlan(store, planId);
    const db = store.read();
    const created = Object.values(db.pieces).filter((p) => p.planId === planId);
    expect(change).toMatchObject({ tool: 'queue_plan', summary: 'Queued 4 pieces, 7 posts' });
    expect(created).toHaveLength(4);
    expect(created.every((p) => p.stage === 'queued' && p.createdBy === 'agent')).toBe(true);
    const ids = new Set(created.map((p) => p.id));
    const outs = Object.values(db.outputs).filter((o) => ids.has(o.pieceId));
    const blocks = Object.values(db.blocks).filter((b) => ids.has(b.pieceId));
    expect(outs).toHaveLength(7);
    const days = [...outs.map((o) => o.scheduledAt?.slice(0, 10)), ...blocks.map((b) => b.date)];
    expect(days).not.toContain('2026-12-25');
    expect(days).not.toContain('2026-12-31');
    expect(db.plans[planId]?.status).toBe('approved');
    expect(() => queuePlan(store, planId)).toThrow('Only a draft plan');

    store.undo(change.id);
    expect(Object.keys(store.read().pieces)).toHaveLength(before);
    expect(store.read().plans[planId]?.status).toBe('draft');
  });

  test('reschedule refuses a day off unless told', () => {
    const store = createStore();
    expect(() => reschedule(store, { kind: 'output', id: 'out-nt-youtube', to: '2026-12-25T19:00' })).toThrow(DayOffError);
    const c = reschedule(store, { kind: 'output', id: 'out-nt-youtube', to: '2026-12-23T19:00' });
    expect(c.detail).toBe('Tue 22 → Wed 23 Dec, 19:00');
    expect(store.read().pieces['piece-note-takers']?.targetDate).toBe('2026-12-23');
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
