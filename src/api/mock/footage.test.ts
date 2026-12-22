import { expect, test } from 'vitest';
import { matchFiles, shotNumberIn, unlinkedFiles } from '../../domain/footage';
import { pieceTabs, stageFlow } from '../../domain/board';
import { seedDb } from './seed';
import { createMockApi } from './index';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const fast = () => createMockApi({ storage: memory(), latency: [0, 0], agentDelay: [0, 0] });

test('a clip name points to its shot; stray clips point nowhere', () => {
  expect(shotNumberIn('SC03_T2.mov')).toBe(3);
  expect(shotNumberIn('MR12-T1.mov')).toBe(12);
  expect(shotNumberIn('IMG_4021.mov')).toBeUndefined();
});

test('the folder shows what is not linked yet, and Match by name links clips to their shots', async () => {
  const db = seedDb();
  const piece = db.pieces['piece-dot-product'];
  if (!piece) throw new Error('missing piece');
  expect(unlinkedFiles(db, piece).map((f) => f.name)).toEqual(['SC03_T1.mov', 'SC03_T2.mov', 'SC04_T1.mov', 'IMG_4021.mov']);
  expect(matchFiles(db, piece).map((m) => [m.shotId, m.file.name])).toEqual([['shot-sc-03', 'SC03_T1.mov'], ['shot-sc-03', 'SC03_T2.mov'], ['shot-sc-04', 'SC04_T1.mov']]);

  const api = fast();
  expect(await api.matchFiles('piece-dot-product')).toBe(3);
  const shots = (await api.getSnapshot()).shots;
  expect(shots['shot-sc-03']?.takes.map((t) => [t.clip, t.kept])).toEqual([['SC03_T1.mov', true], ['SC03_T2.mov', false]]);
  expect(shots['shot-sc-03']?.done).toBe(true);
});

test('linking by hand adds a take; unlinking keeps the file in the folder', async () => {
  const api = fast();
  await api.linkClip('shot-sc-05', 'IMG_4021.mov');
  let db = await api.getSnapshot();
  const take = db.shots['shot-sc-05']?.takes[0];
  expect(take?.clip).toBe('IMG_4021.mov');
  await api.unlinkTake('shot-sc-05', take?.id ?? '');
  db = await api.getSnapshot();
  expect(db.shots['shot-sc-05']?.takes).toEqual([]);
  expect(db.pieces['piece-dot-product']?.footage?.some((f) => f.name === 'IMG_4021.mov')).toBe(true);
});

test('a photo piece is photos and a caption: Photos tab, no script, photos fill frames in order', async () => {
  const db = seedDb();
  const desk = db.pieces['piece-desk-setup'];
  if (!desk) throw new Error('missing piece');
  expect(pieceTabs(desk)).toEqual(['research', 'photos', 'publish', 'results']);
  expect(stageFlow(desk)).toEqual(['queued', 'production', 'scheduled', 'published']);
  const api = fast();
  expect(await api.matchFiles('piece-desk-setup')).toBe(4);
  const shots = (await api.getSnapshot()).shots;
  expect(['shot-ds-01', 'shot-ds-02', 'shot-ds-03', 'shot-ds-04'].map((id) => shots[id]?.takes[0]?.clip)).toEqual(['IMG_2101.jpg', 'IMG_2102.jpg', 'IMG_2103.jpg', 'IMG_2104.jpg']);
});
