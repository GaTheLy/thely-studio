import type { FootageFile, Output, Piece, Task, WorkBlock } from '../../../domain/types';

// The 11 pieces on the board (docs/DOMAIN.md, seed data).

/** What's in each footage folder (simulated in phase 1). Linked takes match these names. */
const clips = (prefix: string, shot: number, n: number, day: string): FootageFile[] =>
  Array.from({ length: n }, (_, i) => ({ name: `${prefix}${String(shot).padStart(2, '0')}_T${i + 1}.mov`, kind: 'video' as const, durationSec: 6 + i, at: `${day}T07:${String(10 + shot * 4 + i).padStart(2, '0')}` }));
// Shots 01 and 02 are linked; 03 and 04 were filmed but not linked yet; one stray clip matches no shot.
const SHORTCUT_FOOTAGE: FootageFile[] = [...clips('SC', 1, 4, '2026-12-11'), ...clips('SC', 2, 1, '2026-12-11'), ...clips('SC', 3, 2, '2026-12-11'), ...clips('SC', 4, 1, '2026-12-11'), { name: 'IMG_4021.mov', kind: 'video', durationSec: 14, at: '2026-12-11T07:40' }];
const MORNING_FOOTAGE: FootageFile[] = [...clips('MR', 1, 3, '2026-12-08'), ...clips('MR', 2, 2, '2026-12-08'), ...clips('MR', 3, 1, '2026-12-08'), ...clips('MR', 4, 2, '2026-12-08')];
// The "before" photos are taken; the "after" ones come on the shoot day.
const DESK_PHOTOS: FootageFile[] = ['IMG_2101.jpg', 'IMG_2102.jpg', 'IMG_2103.jpg', 'IMG_2104.jpg'].map((name, i) => ({ name, kind: 'photo' as const, at: `2026-12-10T18:0${i}` }));

/** Each seed piece comes from its own idea, `idea-<slug>` (made in seed/ideas.ts). */
const piece = (p: Omit<Piece, 'findIds' | 'createdBy' | 'scriptStyle' | 'hasShotList' | 'ideaId'> & Partial<Piece>): Piece => ({
  ideaId: p.id.replace(/^piece-/, 'idea-'),
  findIds: [],
  createdBy: 'user',
  scriptStyle: 'doc',
  hasShotList: false,
  ...p,
});

export const pieces: Piece[] = [
  piece({ id: 'piece-batch-filming', title: 'Why I stopped batch-filming on Sundays', format: 'article', stage: 'queued', targetDate: '2026-12-16', createdBy: 'agent', topicId: 'topic-remote' }),
  piece({ id: 'piece-three-tab', title: 'My three-tab browser rule', format: 'short', stage: 'queued', targetDate: '2026-12-17', hasShotList: true, createdBy: 'agent', topicId: 'topic-focus' }),
  piece({ id: 'piece-note-takers', title: 'I tested 4 AI note-takers for a month', format: 'long-video', stage: 'writing', targetDate: '2026-12-22', scriptStyle: 'timed', hasShotList: true, topicId: 'topic-tools' }),
  piece({ id: 'piece-year-daily', title: 'What a year of posting daily taught me', format: 'article', stage: 'writing', topicId: 'topic-focus' }),
  piece({ id: 'piece-notion-obsidian', title: 'Notion vs Obsidian, after three years', format: 'article', stage: 'writing', topicId: 'topic-tools' }),
  piece({ id: 'piece-shortcut', title: 'One shortcut that saves me an hour a week', format: 'short', stage: 'production', targetDate: '2026-12-20', hasShotList: true, topicId: 'topic-tools', footageFolder: '~/Movies/CDE/One shortcut', footage: SHORTCUT_FOOTAGE }),
  piece({ id: 'piece-desk-setup', title: 'Desk setup, before and after', format: 'photo', stage: 'production', targetDate: '2026-12-28', scriptStyle: 'none', hasShotList: true, topicId: 'topic-desk', footageFolder: '~/Pictures/CDE/Desk setup', footage: DESK_PHOTOS }),
  piece({ id: 'piece-morning-routine', title: 'The morning routine that finally stuck', format: 'long-video', stage: 'editing', targetDate: '2026-12-18', scriptStyle: 'timed', hasShotList: true, topicId: 'topic-focus', footageFolder: '~/Movies/CDE/Morning routine', footage: MORNING_FOOTAGE }),
  piece({ id: 'piece-subscriptions', title: '3 subscriptions I cancelled this year', format: 'article', stage: 'scheduled', targetDate: '2026-12-15', topicId: 'topic-tools' }),
  piece({ id: 'piece-desk-tour', title: 'My 2026 desk tour', format: 'photo', stage: 'published', targetDate: '2026-12-09', scriptStyle: 'none', topicId: 'topic-desk' }),
  piece({ id: 'piece-phone-grey', title: 'Why my phone is grey all day', format: 'short', stage: 'published', targetDate: '2026-12-10', hasShotList: true, topicId: 'topic-focus' }),
];

const out = (
  id: string,
  pieceId: string,
  platform: Output['platform'],
  label: string,
  scheduledAt: string | undefined,
  status: Output['status'],
  extra: Partial<Output> = {},
): Output => ({ id, pieceId, platform, kind: 'main', label, scheduledAt, status, ...extra });

const vertical = (pieceId: string, prefix: string, date: string, status: Output['status'], kind: Output['kind'] = 'main') => [
  out(`out-${prefix}-tiktok`, pieceId, 'tiktok', kind === 'main' ? 'TikTok' : 'Vertical cut', `${date}T12:00`, status, { kind }),
  out(`out-${prefix}-reels`, pieceId, 'reels', kind === 'main' ? 'Reels' : 'Vertical cut', `${date}T12:00`, status, { kind }),
  out(`out-${prefix}-shorts`, pieceId, 'shorts', kind === 'main' ? 'Shorts' : 'Vertical cut', `${date}T18:00`, status, { kind }),
];

/** The LinkedIn teaser, as it is now (after the agent's save_draft this morning). */
export const teaser = out('out-mr-teaser', 'piece-morning-routine', 'linkedin', 'LinkedIn teaser', '2026-12-17T08:30', 'ready', {
  kind: 'teaser',
  linksTo: 'out-mr-youtube',
  caption: 'I tried every morning routine on the internet for a year. One stuck. The full video is out Friday at 19:00.',
});

export const morningYoutube = out('out-mr-youtube', 'piece-morning-routine', 'youtube', 'YouTube', '2026-12-18T19:00', 'ready', {
  title: 'The morning routine that finally stuck',
  titleOptions: ['The morning routine that finally stuck', 'I tried every morning routine. This one stuck', 'One year, one morning routine'],
  description: 'I tried every morning routine on the internet for a year. This is the twelve-minute one that stuck, and why the others did not.',
  tags: ['morning routine', 'habits', 'productivity', 'focus'],
  thumbnails: [
    { id: 'th-mr-1', text: '12 MINUTES', why: 'General advice: your face plus a number reads at phone size.' },
    { id: 'th-mr-2', text: '1 YEAR / 1 ROUTINE', why: 'General advice: a time span promises a result.' },
    { id: 'th-mr-3', text: 'BEFORE / AFTER', why: 'General advice: a split shows the change before anyone reads a word.' },
  ],
});

/** The vertical cut's captions differ by platform: TikTok asks, Reels asks for a save, Shorts needs a title. */
const MR_VERTICAL: Record<string, Partial<Output>> = {
  tiktok: { caption: 'Twelve minutes, every morning, even on bad days. Would you try it?', coverText: '12 minutes', hashtags: ['#morningroutine', '#habits', '#productivity'] },
  reels: { caption: 'The only morning routine that survived a whole year.\n\nSave this for tomorrow morning.', coverText: 'The one that stuck', hashtags: ['#morningroutine', '#habits', '#wfh'] },
  shorts: { title: 'The 12-minute morning routine that stuck', caption: 'Water, light, one page. That is the whole thing.', hashtags: ['#morningroutine', '#habits'] },
};

export const outputs: Output[] = [
  out('out-bf-linkedin', 'piece-batch-filming', 'linkedin', 'LinkedIn', '2026-12-16T08:30', 'draft'),
  ...vertical('piece-three-tab', 'tt', '2026-12-17', 'draft'),
  out('out-nt-youtube', 'piece-note-takers', 'youtube', 'YouTube', '2026-12-22T19:00', 'draft'),
  out('out-nt-vertical', 'piece-note-takers', 'tiktok', 'Vertical cut', undefined, 'draft', { kind: 'vertical-cut' }),
  out('out-yd-linkedin', 'piece-year-daily', 'linkedin', 'LinkedIn', undefined, 'draft'),
  out('out-yd-medium', 'piece-year-daily', 'medium', 'Medium cross-post', undefined, 'draft', { kind: 'crosspost', linksTo: 'out-yd-linkedin' }),
  out('out-no-medium', 'piece-notion-obsidian', 'medium', 'Medium', undefined, 'draft'),
  ...vertical('piece-shortcut', 'sc', '2026-12-20', 'draft'),
  out('out-ds-instagram', 'piece-desk-setup', 'instagram', 'Instagram', '2026-12-28T12:00', 'draft'),
  morningYoutube,
  ...vertical('piece-morning-routine', 'mr', '2026-12-19', 'ready', 'vertical-cut').map((o) => ({ ...o, cut: { from: '03:02', to: '03:47' }, ...MR_VERTICAL[o.platform] })),
  teaser,
  out('out-sub-linkedin', 'piece-subscriptions', 'linkedin', 'LinkedIn', '2026-12-15T08:30', 'reminder-set'),
  out('out-dt-instagram', 'piece-desk-tour', 'instagram', 'Instagram', '2026-12-09T12:00', 'posted', { postedAt: '2026-12-09T12:04' }),
  ...vertical('piece-phone-grey', 'pg', '2026-12-10', 'posted').map((o) => ({ ...o, postedAt: o.scheduledAt })),
];

const block = (id: string, pieceId: string, kind: WorkBlock['kind'], date: string, hours: number, time?: string, label?: string): WorkBlock => ({
  id, pieceId, kind, date, hours, time, label,
});

export const blocks: WorkBlock[] = [
  block('wb-mr-broll', 'piece-morning-routine', 'broll', '2026-12-11', 1, '07:00', '2 B-roll shots'),
  block('wb-mr-edit-1', 'piece-morning-routine', 'edit', '2026-12-14', 2),
  block('wb-mr-edit-2', 'piece-morning-routine', 'edit', '2026-12-15', 2),
  block('wb-mr-edit-3', 'piece-morning-routine', 'edit', '2026-12-16', 2),
  block('wb-mr-export', 'piece-morning-routine', 'export-due', '2026-12-17', 0, '18:00'),
  block('wb-sc-shoot', 'piece-shortcut', 'shoot', '2026-12-14', 1.5, '07:00'),
  block('wb-sc-edit', 'piece-shortcut', 'edit', '2026-12-15', 1.5),
  block('wb-nt-shoot', 'piece-note-takers', 'shoot', '2026-12-17', 4, '09:00'),
  block('wb-nt-edit-1', 'piece-note-takers', 'edit', '2026-12-20', 3),
  block('wb-nt-edit-2', 'piece-note-takers', 'edit', '2026-12-21', 3),
  block('wb-nt-edit-3', 'piece-note-takers', 'edit', '2026-12-22', 2),
  block('wb-nt-export', 'piece-note-takers', 'export-due', '2026-12-22', 0, '12:00'),
  block('wb-ds-shoot', 'piece-desk-setup', 'shoot', '2026-12-19', 1, '10:00', '12 frames'),
];

export const tasks: Task[] = [
  { id: 'task-mr-broll', pieceId: 'piece-morning-routine', title: 'Film the 2 missing B-roll shots', due: '2026-12-11T07:00', done: false, blocks: 'wb-mr-export', source: { kind: 'agent' } },
  { id: 'task-mr-link', pieceId: 'piece-morning-routine', outputId: 'out-mr-teaser', title: 'Add the YouTube link to the LinkedIn teaser', due: '2026-12-18T19:00', done: false, source: { kind: 'agent' } },
  { id: 'task-sc-pin', pieceId: 'piece-shortcut', outputId: 'out-sc-tiktok', title: 'Pin a comment with the exact setting', due: '2026-12-20T12:30', done: false, source: { kind: 'script-line', blockId: 'sb-sc-08' } },
  { id: 'task-pg-pin', pieceId: 'piece-phone-grey', outputId: 'out-pg-tiktok', title: 'Pin a comment with the grey-scale setting', due: '2026-12-10T12:30', done: false, source: { kind: 'script-line', blockId: 'sb-pg-04' } },
];
