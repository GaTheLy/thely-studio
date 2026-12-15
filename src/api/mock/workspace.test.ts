import { expect, test } from 'vitest';
import { applyScriptChoice, defaultWpsForLanguage, suggestSources, voiceFromAnswers } from '../../domain/workspace';
import { seedSettings } from './seed/settings';
import { createMockApi } from './index';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const fast = () => createMockApi({ storage: memory(), latency: [0, 0], agentDelay: [0, 0] });

test('the script answer sets the video templates; articles and photos keep theirs', () => {
  const t = applyScriptChoice(seedSettings.templates, 'two-column');
  expect([t['long-video'].scriptStyle, t.short.scriptStyle, t.article.scriptStyle, t.photo.scriptStyle]).toEqual(['two-column', 'two-column', 'doc', 'none']);
  const timed = applyScriptChoice(seedSettings.templates, 'timed');
  expect([timed.short.shotList, timed.short.scriptStyle]).toEqual([true, 'timed']);
});

test('suggested sources come from the topic, with an honest fallback', () => {
  expect(suggestSources('Sourdough for beginners')).toContain('r/Breadit');
  expect(suggestSources('Birdwatching')).toEqual(['r/birdwatching', '"Birdwatching" on YouTube', 'Google News: Birdwatching']);
  expect(suggestSources('  ')).toEqual([]);
});

test('a voice from three words and a sample preserves the raw sample and supports Indonesian pacing', () => {
  const sample = 'I bake every Sunday. Most loaves fail. That is fine.';
  const v = voiceFromAnswers('New bakers', ['Warm', 'plain', 'curious'], sample, { language: 'id', register: 'Santai aku/kamu' });
  expect(v.rules).toEqual(['Sound warm, plain and curious.', 'Keep sentences around 3 words, like your sample.']);
  expect(v.samples).toEqual([sample]);
  expect(v.language).toBe('id');
  expect(v.register).toBe('Santai aku/kamu');
  expect([v.author, v.basedOn]).toEqual(['user', null]);
  expect(defaultWpsForLanguage('id')).toBe(2.1);
  expect(defaultWpsForLanguage('en')).toBe(2.6);
  expect(suggestSources('Tech AI', 'id').some((s) => s.startsWith('r/'))).toBe(false);
});

test('"Start empty" leads to first run, and its answers change the template defaults', async () => {
  const api = fast();
  await api.resetDemo('empty');
  let db = await api.getSnapshot();
  expect(db.settings.firstRunDone).toBe(false);
  expect(Object.values(db.settings.durations).every((d) => d.basedOn === null)).toBe(true);

  await api.finishFirstRun({
    scriptChoice: 'timed',
    voice: { audience: 'New bakers', words: ['warm', 'plain', 'curious'] },
    weeklyHours: 8,
    daysOff: ['2026-12-25'],
    durations: db.settings.durations,
    topic: { name: 'Sourdough', sources: ['r/Breadit'] },
  });
  db = await api.getSnapshot();
  expect(db.settings.firstRunDone).toBe(true);
  expect(db.settings.templates['long-video'].scriptStyle).toBe('timed');
  expect(db.settings.templates.short.shotList).toBe(true);
  expect(db.settings.weeklyHours).toBe(8);
  expect(db.settings.voice.rules[0]).toBe('Sound warm, plain and curious.');
  expect(Object.values(db.topics).map((t) => [t.name, t.sources])).toEqual([['Sourdough', ['r/Breadit']]]);
  // A new piece now starts from the chosen template.
  const ideaId = await api.createIdea({ title: 'First loaf' });
  const [id = ''] = await api.makeIt({ ideaId, pieces: [{ format: 'short', platforms: ['tiktok'], publishDate: '2026-12-20' }] });
  expect((await api.getSnapshot()).pieces[id]?.scriptStyle).toBe('timed');
});

test('"Skip for now" changes nothing but marks first run done', async () => {
  const api = fast();
  await api.resetDemo('empty');
  const before = (await api.getSnapshot()).settings.templates;
  await api.finishFirstRun(null);
  const db = await api.getSnapshot();
  expect(db.settings.firstRunDone).toBe(true);
  expect(db.settings.templates).toEqual(before);
});
