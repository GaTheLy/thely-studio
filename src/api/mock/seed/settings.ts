import type { Settings } from '../../../domain/types';
import { emptyStrategy, seedStrategy } from './ideas';

const templates: Settings['templates'] = {
  'long-video': { scriptStyle: 'timed', shotList: true, times: 'estimated', platforms: ['youtube'] },
  short: { scriptStyle: 'doc', shotList: true, times: 'estimated', platforms: ['tiktok', 'reels', 'shorts'] },
  article: { scriptStyle: 'doc', shotList: false, times: 'off', platforms: ['linkedin'] },
  carousel: { scriptStyle: 'doc', shotList: false, times: 'off', platforms: ['instagram'] },
  photo: { scriptStyle: 'none', shotList: true, times: 'off', platforms: ['instagram'] },
};

export const seedSettings: Settings = {
  studioName: "Mira's studio",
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
  editorExport: 'capcut',
  advanced: { showTerminal: false, showToolCount: false },
  phone: { paired: true, name: "Mira's iPhone", lastSync: '2026-12-12T08:12', features: { share: true, voiceNotes: true, shootLists: true } },
  footageFolder: '~/Movies/CDE',
  strategy: seedStrategy,
  agent: { mode: 'plan', signedIn: true },
  // Drafted by the agent from three of Mira's posts, so it carries the caret.
  voice: {
    audience: 'People who work from home and want calmer, more focused days, without buying a new system every month.',
    rules: [
      'Say what I tried and what happened, then what I would do again.',
      'Short sentences. One idea per paragraph.',
      'Numbers I measured, never round guesses.',
      'Warm, a little dry. No hype.',
    ],
    avoid: ['game-changer', 'hack', 'insane', 'level up', 'must-have'],
    author: 'agent',
    basedOn: 3,
  },
  researchEvery: 'morning',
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
  editorExport: 'list',
  advanced: { showTerminal: false, showToolCount: false },
  phone: { paired: false, features: { share: true, voiceNotes: true, shootLists: true } },
  footageFolder: '~/Movies/CDE',
  strategy: emptyStrategy,
  agent: { mode: 'plan', signedIn: true },
  voice: { audience: '', rules: [], avoid: [], author: 'user', basedOn: null },
  researchEvery: 'morning',
  firstRunDone: false,
};
