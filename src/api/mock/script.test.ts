import { expect, test } from 'vitest';
import { afterChanges, promiseTask, reviewSummary, shotsFromNotes, tighten } from '../../domain/script';
import type { ScriptBlock } from '../../domain/types';
import { createMockApi } from './index';
import { createStore } from './store';
import { rewriteScript, proposeHooks } from './toolsScript';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const fast = () => createMockApi({ storage: memory(), latency: [0, 0], agentDelay: [0, 0] });
const settle = () => new Promise((r) => setTimeout(r, 20));

test('tighten cuts filler, and leaves a line alone when there is nothing to cut', () => {
  expect(tighten('I recorded about sixty meetings in total, give or take a few.')).toBe('I recorded about sixty meetings.');
  expect(tighten('So let me draw it instead.')).toBe('Let me draw it instead.');
  expect(tighten('Nobody hands you the answer. That is the point.')).toBeNull();
});

test('a line promising something after posting becomes a task title', () => {
  expect(promiseTask('The exact setting is in the pinned comment.')).toBe('Pin the comment this line promises');
  expect(promiseTask('Try it with two vectors of your own.')).toBeNull();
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
  const before = (await api.getSnapshot()).scripts['piece-backprop'];
  for (const style of ['doc', 'two-column', 'timed', 'doc', 'timed'] as const) await api.setScriptStyle('piece-backprop', style);
  const db = await api.getSnapshot();
  expect(db.scripts['piece-backprop']).toEqual(before);
  expect(db.pieces['piece-backprop']?.scriptStyle).toBe('timed');
});

test('an agent rewrite never changes a line the user typed in', async () => {
  const api = fast();
  // A piece made from an idea, with a first draft the agent wrote.
  const [pieceId = ''] = await api.makeIt({ ideaId: 'idea-eigenvectors', pieces: [{ format: 'carousel', platforms: ['instagram'], publishDate: '2026-12-13' }] });
  await api.sendMessage(`piece:${pieceId}`, 'Write a first draft');
  await settle();
  let db = await api.getSnapshot();
  const piece = db.pieces[pieceId];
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

test('tightening the AI tutors script waits for the pending review; reviewing then rewriting keeps a version', async () => {
  const api = fast();
  const t = 'piece:piece-ai-tutors';
  await api.sendMessage(t, 'Tighten it');
  await settle();
  expect((await api.getThread(t)).at(-1)?.text).toContain('already a rewrite waiting for review in v3');

  await api.reviewChanges('piece-ai-tutors', true);
  let s = (await api.getSnapshot()).scripts['piece-ai-tutors'];
  expect(reviewSummary(s?.blocks ?? []).pending).toBe(false);
  expect(s?.blocks.map((b) => b.id)).not.toContain('sb-nt-02');

  // sb-nt-07 is the agent's own line: rewritten as a tracked change in v4, with v3 kept.
  await api.updateScriptBlock('piece-ai-tutors', 'sb-nt-07', { audio: 'I scored each one on accuracy, explanations and what it costs.' });
  await api.sendMessage(t, 'Tighten it');
  await settle();
  s = (await api.getSnapshot()).scripts['piece-ai-tutors'];
  expect(s?.versions?.at(-1)?.version).toBe(3);
});

test('a comment sent to the agent comes back as a suggestion on that line, using a number the script has', async () => {
  const api = fast();
  await api.sendComment('piece-ai-tutors', 'sb-nt-04', 'cm-nt-1');
  await settle();
  const db = await api.getSnapshot();
  const block = db.scripts['piece-ai-tutors']?.blocks.find((b) => b.id === 'sb-nt-04');
  expect(block?.audio).toBe('Same problems, same notebook, same hour, for 30 days.');
  expect(block?.suggestion?.text).toContain('62 problems');
  expect(block?.comments?.[0]?.sentToAgent).toBe(true);
});

test('"Make a shot list" adds a shot for each filming note without one; Undo removes them', async () => {
  const api = fast();
  await api.insertScriptBlock('piece-dot-product', 'sb-sc-09', { audio: 'That is the whole trick.', visual: 'Close-up, smile' });
  const made = await api.makeShotList('piece-dot-product');
  let db = await api.getSnapshot();
  const shots = Object.values(db.shots).filter((s) => s.pieceId === 'piece-dot-product');
  expect(shots).toHaveLength(10);
  expect(shots.find((s) => s.order === 10)?.framing).toBe('close-up');
  await api.undoChange(made.id);
  db = await api.getSnapshot();
  expect(Object.values(db.shots).filter((s) => s.pieceId === 'piece-dot-product')).toHaveLength(9);
});

test('a rewrite of a filmed line leaves a suggestion on its shot and never changes the shot', async () => {
  const store = createStore(memory());
  // Make shot 2's line the agent's own, with filler to cut.
  store.write((tx) => {
    const s = tx.must('scripts', 'piece-dot-product');
    tx.put('scripts', 'piece-dot-product', { ...s, blocks: s.blocks.map((b) => (b.id === 'sb-sc-02' ? { ...b, audio: "So here's the problem it really fixes.", author: 'agent', userEdited: false } : b)) });
  });
  const r = rewriteScript(store, 'piece-dot-product', tighten, 'Tightened');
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

test('asking for 3 hooks gives 3 new ones beside the current hook', () => {
  const store = createStore();
  proposeHooks(store, 'piece-dot-product', ['One', 'Two', 'Three', 'Four']);
  expect(store.read().scripts['piece-dot-product']?.hookOptions?.map((o) => o.text).slice(1)).toEqual(['One', 'Two', 'Three']);
});

test('picking a hook option writes it into the hook line as the user\'s own', async () => {
  const api = fast();
  await api.sendMessage('piece:piece-dot-product', 'Give me three hooks');
  await settle();
  let s = (await api.getSnapshot()).scripts['piece-dot-product'];
  expect(s?.hookOptions?.map((o) => o.selected)).toEqual([true, false, false]);
  const pick = s?.hookOptions?.[1];
  await api.pickScriptHook('piece-dot-product', pick?.id ?? '');
  s = (await api.getSnapshot()).scripts['piece-dot-product'];
  expect(s?.blocks.find((b) => b.id === 'sb-sc-01')?.audio).toBe(pick?.text);
  expect(afterChanges(s?.blocks ?? []).length).toBe(s?.blocks.length);
});

test('saving a line that promises a pinned comment adds an after-posting task with a receipt', async () => {
  const api = fast();
  await api.updateScriptBlock('piece-three-questions', 'sb-tt-03', { audio: 'The full rule is in the pinned comment.' });
  await settle();
  const db = await api.getSnapshot();
  const task = Object.values(db.tasks).find((t) => t.source?.kind === 'script-line' && t.source.blockId === 'sb-tt-03');
  expect(task?.due).toBe('2026-12-17T12:00');
  expect(Object.values(db.changes).some((c) => c.tool === 'add_task' && c.target?.id === task?.id)).toBe(true);
});

test('one line of a rewrite can be accepted or rejected on its own', async () => {
  const api = fast();
  await api.reviewChanges('piece-ai-tutors', true, ['sb-nt-02', 'sb-nt-03']);
  await api.reviewChanges('piece-ai-tutors', false, ['sb-nt-05', 'sb-nt-06']);
  const blocks = (await api.getSnapshot()).scripts['piece-ai-tutors']?.blocks ?? [];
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
  await api.restoreVersion('piece-ai-tutors', 1);
  const s = (await api.getSnapshot()).scripts['piece-ai-tutors'];
  expect(s?.version).toBe(4);
  expect(s?.blocks.some((b) => b.change)).toBe(false);
  expect(s?.blocks.map((b) => b.id)).not.toContain('sb-nt-07');
  expect(s?.versions?.at(-1)?.version).toBe(3);
});

test('stages move one step forward at a time, and back freely', async () => {
  const api = fast();
  await expect(api.moveStage('piece-three-questions', 'editing')).rejects.toThrow('goes to Writing next');
  await api.moveStage('piece-three-questions', 'writing');
  await api.moveStage('piece-three-questions', 'production');
  await api.moveStage('piece-three-questions', 'queued');
  expect((await api.getSnapshot()).pieces['piece-three-questions']?.stage).toBe('queued');
});
