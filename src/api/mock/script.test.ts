import { expect, test } from 'vitest';
import { afterChanges, promiseTask, reviewSummary, shotsFromNotes, tighten } from '../../domain/script';
import type { ScriptBlock } from '../../domain/types';
import { createMockApi } from './index';
import { createStore } from './store';
import { rewriteScript } from './toolsScript';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const fast = () => createMockApi({ storage: memory(), latency: [0, 0], agentDelay: [0, 0] });
const settle = () => new Promise((r) => setTimeout(r, 20));

test('tighten cuts filler, and leaves a line alone when there is nothing to cut', () => {
  expect(tighten('I recorded about sixty meetings in total, give or take a few.')).toBe('I recorded about sixty meetings.');
  expect(tighten('So I made one key do it.')).toBe('I made one key do it.');
  expect(tighten('Grey makes it a tool again.')).toBeNull();
});

test('a line promising something after posting becomes a task title', () => {
  expect(promiseTask('The exact setting is in the pinned comment.')).toBe('Pin the comment this line promises');
  expect(promiseTask('Try it tomorrow morning.')).toBeNull();
});

test('filming notes become shots, skipping lines that already have one', () => {
  const b = (id: string, audio: string, visual?: string): ScriptBlock => ({ id, audio, visual, author: 'user', userEdited: true });
  const shots = shotsFromNotes([b('a', 'One', 'Close-up, face to camera'), b('b', 'Two'), b('c', 'Three', 'Screen recording, settings'), b('d', 'Four', 'Wide')], [{ scriptBlockId: 'd' }]);
  expect(shots.map((s) => [s.scriptBlockId, s.framing, s.group, s.description])).toEqual([
    ['a', 'close-up', 'Camera', 'Face to camera'],
    ['c', 'screen', 'Screen recordings', 'Settings'],
  ]);
});

test('switching script style back and forth loses nothing', async () => {
  const api = fast();
  const before = (await api.getSnapshot()).scripts['piece-morning-routine'];
  for (const style of ['doc', 'two-column', 'timed', 'doc', 'timed'] as const) await api.setScriptStyle('piece-morning-routine', style);
  const db = await api.getSnapshot();
  expect(db.scripts['piece-morning-routine']).toEqual(before);
  expect(db.pieces['piece-morning-routine']?.scriptStyle).toBe('timed');
});

test('an agent rewrite never changes a line the user typed in', async () => {
  const api = fast();
  // A piece from an approved plan: its script starts from the brief, written by the agent.
  await api.sendMessage('ideas', 'Plan next week');
  await settle();
  let db = await api.getSnapshot();
  const plan = Object.values(db.plans).find((p) => p.status === 'draft');
  await api.approvePlan(plan?.id ?? '');
  db = await api.getSnapshot();
  const piece = Object.values(db.pieces).find((p) => p.ideaId === 'idea-desk-300');
  if (!piece) throw new Error('missing piece');
  const script = db.scripts[piece.id];
  const mine = script?.blocks.find((b) => !b.section);
  if (!script || !mine) throw new Error('missing script');
  // The user types in one line, adding filler the agent would cut.
  await api.updateScriptBlock(piece.id, mine.id, { audio: `${mine.audio} Honestly, it is really just that.` });

  await api.sendMessage(`piece:${piece.id}`, 'Tighten the script');
  await settle();
  db = await api.getSnapshot();
  const after = db.scripts[piece.id];
  const typed = after?.blocks.find((b) => b.id === mine.id);
  expect(typed?.audio).toBe(`${mine.audio} Honestly, it is really just that.`);
  expect(typed?.change).toBeUndefined();
  expect(typed?.suggestion?.text).toBe(`${mine.audio} It is that.`);
  // Every tracked change is on a line the agent wrote.
  const changed = (after?.blocks ?? []).filter((b) => b.change);
  expect(changed.every((b) => !b.userEdited)).toBe(true);
});

test('tightening the note-takers script waits for the pending review; reviewing then rewriting keeps a version', async () => {
  const api = fast();
  const t = 'piece:piece-note-takers';
  await api.sendMessage(t, 'Tighten it');
  await settle();
  expect((await api.getThread(t)).at(-1)?.text).toContain('already a rewrite waiting for review in v3');

  await api.reviewChanges('piece-note-takers', true);
  let s = (await api.getSnapshot()).scripts['piece-note-takers'];
  expect(reviewSummary(s?.blocks ?? []).pending).toBe(false);
  expect(s?.blocks.map((b) => b.id)).not.toContain('sb-nt-02');

  // sb-nt-07 is the agent's own line: rewritten as a tracked change in v4, with v3 kept.
  await api.updateScriptBlock('piece-note-takers', 'sb-nt-07', { audio: 'I scored each one on accuracy, summaries and what it costs.' });
  await api.sendMessage(t, 'Tighten it');
  await settle();
  s = (await api.getSnapshot()).scripts['piece-note-takers'];
  expect(s?.versions?.at(-1)?.version).toBe(3);
});

test('a comment sent to the agent comes back as a suggestion on that line, using a number the script has', async () => {
  const api = fast();
  await api.sendComment('piece-note-takers', 'sb-nt-04', 'cm-nt-1');
  await settle();
  const db = await api.getSnapshot();
  const block = db.scripts['piece-note-takers']?.blocks.find((b) => b.id === 'sb-nt-04');
  expect(block?.audio).toBe('Same meetings, same laptop, same mic, for 30 days.');
  expect(block?.suggestion?.text).toContain('62 meetings');
  expect(block?.comments?.[0]?.sentToAgent).toBe(true);
});

test('"Make a shot list" adds a shot for each filming note without one; Undo removes them', async () => {
  const api = fast();
  await api.insertScriptBlock('piece-shortcut', 'sb-sc-09', { audio: 'That is the whole trick.', visual: 'Close-up, smile' });
  const made = await api.makeShotList('piece-shortcut');
  let db = await api.getSnapshot();
  const shots = Object.values(db.shots).filter((s) => s.pieceId === 'piece-shortcut');
  expect(shots).toHaveLength(10);
  expect(shots.find((s) => s.order === 10)?.framing).toBe('close-up');
  await api.undoChange(made.id);
  db = await api.getSnapshot();
  expect(Object.values(db.shots).filter((s) => s.pieceId === 'piece-shortcut')).toHaveLength(9);
});

test('a rewrite of a filmed line leaves a suggestion on its shot and never changes the shot', async () => {
  const store = createStore(memory());
  // Make shot 2's line the agent's own, with filler to cut.
  store.write((tx) => {
    const s = tx.must('scripts', 'piece-shortcut');
    tx.put('scripts', 'piece-shortcut', { ...s, blocks: s.blocks.map((b) => (b.id === 'sb-sc-02' ? { ...b, audio: "So here's the problem it really fixes.", author: 'agent', userEdited: false } : b)) });
  });
  const r = rewriteScript(store, 'piece-shortcut', tighten, 'Tightened');
  expect(r.rewrote).toBe(1);
  expect(r.shots).toEqual([2]);
  const shot = store.read().shots['shot-sc-02'];
  expect(shot?.line).toBe("Here's the problem it fixes."); // as typed in the seed, untouched
  expect(shot?.suggestion?.text).toBe("Here's the problem it fixes.");
  // The suggestions on the user's lines came after the draft, so they are undone first.
  if (r.suggest) store.undo(r.suggest.id);
  store.undo(r.draft?.id ?? '');
  expect(store.read().shots['shot-sc-02']?.suggestion).toBeUndefined();
});

test('picking a hook option writes it into the hook line as the user\'s own', async () => {
  const api = fast();
  await api.sendMessage('piece:piece-shortcut', 'Give me three hooks');
  await settle();
  let s = (await api.getSnapshot()).scripts['piece-shortcut'];
  expect(s?.hookOptions?.map((o) => o.selected)).toEqual([true, false, false]);
  const pick = s?.hookOptions?.[1];
  await api.pickScriptHook('piece-shortcut', pick?.id ?? '');
  s = (await api.getSnapshot()).scripts['piece-shortcut'];
  expect(s?.blocks.find((b) => b.id === 'sb-sc-01')?.audio).toBe(pick?.text);
  expect(afterChanges(s?.blocks ?? []).length).toBe(s?.blocks.length);
});

test('saving a line that promises a pinned comment adds an after-posting task with a receipt', async () => {
  const api = fast();
  await api.updateScriptBlock('piece-three-tab', 'sb-tt-03', { audio: 'The full rule is in the pinned comment.' });
  await settle();
  const db = await api.getSnapshot();
  const task = Object.values(db.tasks).find((t) => t.source?.kind === 'script-line' && t.source.blockId === 'sb-tt-03');
  expect(task?.due).toBe('2026-12-17T12:00');
  expect(Object.values(db.changes).some((c) => c.tool === 'add_task' && c.target?.id === task?.id)).toBe(true);
});

test('one line of a rewrite can be accepted or rejected on its own', async () => {
  const api = fast();
  await api.reviewChanges('piece-note-takers', true, ['sb-nt-02', 'sb-nt-03']);
  await api.reviewChanges('piece-note-takers', false, ['sb-nt-05', 'sb-nt-06']);
  const blocks = (await api.getSnapshot()).scripts['piece-note-takers']?.blocks ?? [];
  const ids = blocks.map((b) => b.id);
  expect(ids).toContain('sb-nt-03');
  expect(ids).not.toContain('sb-nt-02');
  expect(ids).toContain('sb-nt-05');
  expect(ids).not.toContain('sb-nt-06');
  expect(blocks.find((b) => b.id === 'sb-nt-05')?.change).toBeUndefined();
  expect(blocks.filter((b) => b.change)).toHaveLength(6); // the other two rewrites and two cuts still wait
});

test('restoring a version brings it back as a new one and keeps the current one', async () => {
  const api = fast();
  await api.restoreVersion('piece-note-takers', 1);
  const s = (await api.getSnapshot()).scripts['piece-note-takers'];
  expect(s?.version).toBe(4);
  expect(s?.blocks.some((b) => b.change)).toBe(false);
  expect(s?.blocks.map((b) => b.id)).not.toContain('sb-nt-07');
  expect(s?.versions?.at(-1)?.version).toBe(3);
});

test('stages move one step forward at a time, and back freely', async () => {
  const api = fast();
  await expect(api.moveStage('piece-three-tab', 'editing')).rejects.toThrow('goes to Writing next');
  await api.moveStage('piece-three-tab', 'writing');
  await api.moveStage('piece-three-tab', 'production');
  await api.moveStage('piece-three-tab', 'queued');
  expect((await api.getSnapshot()).pieces['piece-three-tab']?.stage).toBe('queued');
});
