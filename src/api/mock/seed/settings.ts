import type { Settings } from '../../../domain/types';
import { emptyStrategy, seedStrategy } from './ideas';

const templates: Settings['templates'] = {
  'long-video': { scriptStyle: 'timed', shotList: true, platforms: ['youtube'] },
  short: { scriptStyle: 'doc', shotList: true, platforms: ['tiktok', 'reels', 'shorts'] },
  article: { scriptStyle: 'doc', shotList: false, platforms: ['linkedin'] },
  carousel: { scriptStyle: 'doc', shotList: false, platforms: ['instagram', 'linkedin'] },
  photo: { scriptStyle: 'none', shotList: true, platforms: ['instagram'] },
};

export const seedSettings: Settings = {
  studioName: "Abelito's studio",
  weeklyHours: 17,
  daysOff: ['2026-12-25', '2026-12-31', '2027-01-01'],
  readingWordsPerSecond: 2.6,
  durations: {
    short: { hours: 3, spreadDays: 2, basedOn: 8 },
    'long-video': { hours: 12, spreadDays: 5, basedOn: 4 },
    article: { hours: 2, spreadDays: 1, basedOn: 11 },
    carousel: { hours: 2, spreadDays: 1, basedOn: 3 },
    photo: { hours: 1, spreadDays: 1, basedOn: 1 },
  },
  templates,
  advanced: { showTerminal: false, showToolCount: false },
  phone: { paired: false },
  footageFolder: '~/Movies/TheLy',
  strategy: seedStrategy,
  agent: { mode: 'plan', signedIn: true },
  // Drafted by the agent from three of Abelito's posts, so it carries the caret.
  voice: {
    audience: 'People learning AI who want the intuition before the equations, without another 40-hour course.',
    rules: [
      'Draw it first. The equation comes second.',
      'Short sentences. One idea per paragraph.',
      'Numbers I measured, never round guesses.',
      'Friendly, a little nerdy. No hype.',
    ],
    avoid: ['game-changer', 'revolutionary', 'insane', 'simply', 'AI guru'],
    author: 'agent',
    basedOn: 3,
  },
  firstRunDone: true,
};

/** "Start empty": no history, so every duration is a starting guess, on the slow side on purpose. */
export const emptySettings: Settings = {
  studioName: 'Your studio',
  weeklyHours: 10,
  daysOff: [],
  readingWordsPerSecond: 2.6,
  durations: {
    short: { hours: 4, spreadDays: 2, basedOn: null },
    'long-video': { hours: 15, spreadDays: 6, basedOn: null },
    article: { hours: 3, spreadDays: 1, basedOn: null },
    carousel: { hours: 3, spreadDays: 1, basedOn: null },
    photo: { hours: 2, spreadDays: 1, basedOn: null },
  },
  templates,
  advanced: { showTerminal: false, showToolCount: false },
  phone: { paired: false },
  footageFolder: '~/Movies/TheLy',
  strategy: emptyStrategy,
  agent: { mode: 'plan', signedIn: true },
  voice: { audience: '', rules: [], avoid: [], author: 'user', basedOn: null },
  firstRunDone: false,
};
