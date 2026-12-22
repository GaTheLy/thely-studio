import { expect, test } from 'vitest';
import { brollCsv, brollRows } from '../../domain/edit';
import { chapters, feedPreview } from '../../domain/publish';
import { seedDb } from './seed';
import { createMockApi } from './index';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const fast = () => createMockApi({ storage: memory(), latency: [0, 0], agentDelay: [0, 0] });
const settle = () => new Promise((r) => setTimeout(r, 20));
const MR = 'piece-backprop';

test('YouTube chapters come from the script headings and their times', () => {
  const db = seedDb();
  expect(chapters(db.scripts[MR]?.blocks ?? [], 2.6)).toBe('00:00 Hook\n00:30 The explanation\n03:02 Why it stuck');
});

test('the LinkedIn preview cuts at about 210 characters, on a word', () => {
  const long = 'word '.repeat(60).trim();
  const p = feedPreview(long);
  expect(p.more).toBe(true);
  expect(p.shown.length).toBeLessThanOrEqual(210);
  expect(p.shown.endsWith('word')).toBe(true);
  expect(feedPreview('short').more).toBe(false);
});

test('the B-roll list is the B-roll shots, where they go, and what is not shot yet; the hand-off CSV lists them', () => {
  const db = seedDb();
  const rows = brollRows(db, MR);
  expect(rows.map((r) => [r.n, r.at, r.clip ?? 'Not shot yet'])).toEqual([[5, '00:30', 'Not shot yet'], [6, '03:02', 'Not shot yet']]);
  const piece = db.pieces[MR];
  if (!piece) throw new Error('missing piece');
  const csv = brollCsv(piece, rows);
  expect(csv.filename).toBe('the-backprop-explanation-that-finally-stuck-broll.csv');
  expect(csv.content.split('\n')[0]).toBe('#,Shot,Where it goes,Clip,Take');
});

test('the backprop explanation goes from Editing to Published through the UI\'s writes, posts from reminder-set to posted', async () => {
  const api = fast();
  await api.resolveSlip('task-mr-broll', 'stock');
  await api.setReminders(MR);
  let db = await api.getSnapshot();
  const posts = Object.values(db.outputs).filter((o) => o.pieceId === MR);
  expect(posts.every((o) => o.status === 'reminder-set')).toBe(true);
  expect(db.pieces[MR]?.stage).toBe('scheduled');
  expect(Object.values(db.tasks).filter((t) => t.pieceId === MR).map((t) => t.title)).toEqual(
    expect.arrayContaining(['Reply to comments for the first hour', 'Add the 48-hour numbers in Results']),
  );
  for (const o of posts) await api.markPosted(o.id);
  db = await api.getSnapshot();
  expect(Object.values(db.outputs).filter((o) => o.pieceId === MR).every((o) => o.status === 'posted')).toBe(true);
  expect(db.pieces[MR]?.stage).toBe('published');

  const change = await api.readScreenshot(MR);
  db = await api.getSnapshot();
  expect(change?.tool).toBe('enter_results');
  expect(posts.every((o) => db.results[o.id]?.views)).toBe(true);
});

test('captions differ by platform, and a caption the user typed only gets a suggestion', async () => {
  const api = fast();
  await api.updateOutput('out-tt-reels', { caption: 'My own Reels caption.' });
  await api.sendMessage('piece:piece-three-questions', 'Draft the captions');
  await settle();
  const db = await api.getSnapshot();
  const [tt, reels, shorts] = ['out-tt-tiktok', 'out-tt-reels', 'out-tt-shorts'].map((id) => db.outputs[id]);
  expect(tt?.caption).toContain('Would you try it?');
  expect(shorts?.title).toBe('My three-question rule for AI papers');
  expect(reels?.caption).toBe('My own Reels caption.');
  expect(reels?.suggestion?.field).toBe('caption');
  expect(reels?.suggestion?.text).toContain('Save this');
});

test('the teaser fix rewords "out Friday" to the new day and adds the link task; Undo puts it back', async () => {
  const api = fast();
  await api.moveOutput('out-mr-youtube', '2026-12-19T19:00');
  const change = await api.fixLinkOrder('out-mr-teaser');
  let db = await api.getSnapshot();
  expect(db.outputs['out-mr-teaser']?.caption).toBe('I tried every backprop explanation on the internet. One stuck. The full video is out Saturday at 19:00.');
  expect(Object.values(db.tasks).some((t) => t.outputId === 'out-mr-teaser' && t.due === '2026-12-19T19:00')).toBe(true);
  await api.undoChange(change.id);
  db = await api.getSnapshot();
  expect(db.outputs['out-mr-teaser']?.caption).toContain('out Friday at 19:00');
});

test('posts can be added and removed: a vertical cut the day after, a teaser the day before, linked to the main post', async () => {
  const api = fast();
  const cut = await api.addOutput('piece-ai-tutors', { kind: 'vertical-cut', platform: 'reels' });
  const teaser = await api.addOutput('piece-ai-tutors', { kind: 'teaser', platform: 'linkedin' });
  let db = await api.getSnapshot();
  expect([db.outputs[cut]?.label, db.outputs[cut]?.scheduledAt]).toEqual(['Vertical cut', '2026-12-23T12:00']);
  expect([db.outputs[teaser]?.label, db.outputs[teaser]?.scheduledAt, db.outputs[teaser]?.linksTo]).toEqual(['LinkedIn teaser', '2026-12-21T08:30', 'out-nt-youtube']);
  // The main post can't go while the teaser links to it; the teaser can.
  await expect(api.removeOutput('out-nt-youtube')).rejects.toThrow('links to this post');
  await api.removeOutput(teaser);
  db = await api.getSnapshot();
  expect(db.outputs[teaser]).toBeUndefined();
});

test('a new piece can pick its platforms', async () => {
  const api = fast();
  const ideaId = await api.createIdea({ title: 'Desk lamp test' });
  const [id = ''] = await api.makeIt({ ideaId, pieces: [{ format: 'short', platforms: ['tiktok', 'shorts'], publishDate: '2026-12-26' }] });
  const db = await api.getSnapshot();
  expect(Object.values(db.outputs).filter((o) => o.pieceId === id).map((o) => o.platform)).toEqual(['tiktok', 'shorts']);
});
