import type { FootageFile, Output, Piece, Task, WorkBlock } from '../../../domain/types';

// The 11 pieces on the board (docs/DOMAIN.md, seed data).

/** What's in each footage folder (simulated in phase 1). Linked takes match these names. */
const clips = (prefix: string, shot: number, n: number, day: string): FootageFile[] =>
  Array.from({ length: n }, (_, i) => ({ name: `${prefix}${String(shot).padStart(2, '0')}_T${i + 1}.mov`, kind: 'video' as const, durationSec: 6 + i, at: `${day}T07:${String(10 + shot * 4 + i).padStart(2, '0')}` }));
// Shots 01 and 02 are linked; 03 and 04 were filmed but not linked yet; one stray clip matches no shot.
const DOT_FOOTAGE: FootageFile[] = [...clips('SC', 1, 4, '2026-12-11'), ...clips('SC', 2, 1, '2026-12-11'), ...clips('SC', 3, 2, '2026-12-11'), ...clips('SC', 4, 1, '2026-12-11'), { name: 'IMG_4021.mov', kind: 'video', durationSec: 14, at: '2026-12-11T07:40' }];
const BACKPROP_FOOTAGE: FootageFile[] = [...clips('MR', 1, 3, '2026-12-08'), ...clips('MR', 2, 2, '2026-12-08'), ...clips('MR', 3, 1, '2026-12-08'), ...clips('MR', 4, 2, '2026-12-08')];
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
  piece({ id: 'piece-friday-training', title: 'Why I stopped training models on Fridays', format: 'article', stage: 'queued', targetDate: '2026-12-16', createdBy: 'agent', topicId: 'topic-engineer' }),
  piece({ id: 'piece-three-questions', title: 'My three-question rule for AI papers', format: 'short', stage: 'queued', targetDate: '2026-12-17', hasShotList: true, createdBy: 'agent', topicId: 'topic-ai' }),
  piece({ id: 'piece-ai-tutors', title: 'I let 4 AI tutors teach me linear algebra for a month', format: 'long-video', stage: 'writing', targetDate: '2026-12-22', scriptStyle: 'timed', hasShotList: true, topicId: 'topic-ai' }),
  piece({ id: 'piece-year-daily', title: 'What a year of posting daily taught me', format: 'article', stage: 'writing', topicId: 'topic-academy' }),
  piece({ id: 'piece-pytorch-mlx', title: 'PyTorch vs MLX on a Mac, after a year', format: 'article', stage: 'writing', topicId: 'topic-ai' }),
  piece({ id: 'piece-dot-product', title: 'One picture that makes the dot product click', format: 'short', stage: 'production', targetDate: '2026-12-20', hasShotList: true, topicId: 'topic-math', footageFolder: '~/Movies/TheLy/Dot product', footage: DOT_FOOTAGE }),
  piece({ id: 'piece-desk-setup', title: 'My AI engineer desk, before and after', format: 'photo', stage: 'production', targetDate: '2026-12-28', scriptStyle: 'none', hasShotList: true, topicId: 'topic-engineer', footageFolder: '~/Pictures/TheLy/Desk setup', footage: DESK_PHOTOS }),
  piece({ id: 'piece-backprop', title: 'The backprop explanation that finally stuck', format: 'long-video', stage: 'editing', targetDate: '2026-12-18', scriptStyle: 'timed', hasShotList: true, topicId: 'topic-math', footageFolder: '~/Movies/TheLy/Backprop', footage: BACKPROP_FOOTAGE }),
  piece({ id: 'piece-subscriptions', title: '3 AI subscriptions I cancelled this year', format: 'article', stage: 'scheduled', targetDate: '2026-12-15', topicId: 'topic-ai' }),
  piece({ id: 'piece-formula-wall', title: 'My wall of formulas', format: 'photo', stage: 'published', targetDate: '2026-12-09', scriptStyle: 'none', topicId: 'topic-math' }),
  piece({ id: 'piece-academy-day', title: 'What a day at the Apple Developer Academy looks like', format: 'short', stage: 'published', targetDate: '2026-12-10', hasShotList: true, topicId: 'topic-academy' }),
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
export const teaser = out('out-mr-teaser', 'piece-backprop', 'linkedin', 'LinkedIn teaser', '2026-12-17T08:30', 'ready', {
  kind: 'teaser',
  linksTo: 'out-mr-youtube',
  caption: 'I tried every backprop explanation on the internet. One stuck. The full video is out Friday at 19:00.',
});

export const backpropYoutube = out('out-mr-youtube', 'piece-backprop', 'youtube', 'YouTube', '2026-12-18T19:00', 'ready', {
  title: 'The backprop explanation that finally stuck',
  titleOptions: ['The backprop explanation that finally stuck', 'I tried every backprop explanation. This one stuck', 'One neuron, one mistake: backprop'],
  description: 'I tried every backprop explanation on the internet. This is the twelve-minute one that stuck, and why the others did not.',
  tags: ['backpropagation', 'machine learning', 'neural networks', 'math'],
  thumbnails: [
    { id: 'th-mr-1', text: '12 MINUTES', why: 'General advice: your face plus a number reads at phone size.' },
    { id: 'th-mr-2', text: '1 NEURON / 1 MISTAKE', why: 'General advice: small numbers make a hard topic look doable.' },
    { id: 'th-mr-3', text: 'BEFORE / AFTER', why: 'General advice: a split shows the change before anyone reads a word.' },
  ],
});

/** The vertical cut's captions differ by platform: TikTok asks, Reels asks for a save, Shorts needs a title. */
const MR_VERTICAL: Record<string, Partial<Output>> = {
  tiktok: { caption: 'Twelve minutes, one neuron, no calculus until the end. Would you watch it?', coverText: '12 minutes', hashtags: ['#machinelearning', '#math', '#backprop'] },
  reels: { caption: 'The only backprop explanation that stuck.\n\nSave this for your next study session.', coverText: 'The one that stuck', hashtags: ['#machinelearning', '#math', '#studytok'] },
  shorts: { title: 'Backprop with one neuron', caption: 'One neuron, one mistake, one question. That is the whole thing.', hashtags: ['#machinelearning', '#math'] },
};

export const outputs: Output[] = [
  out('out-bf-linkedin', 'piece-friday-training', 'linkedin', 'LinkedIn', '2026-12-16T08:30', 'draft'),
  ...vertical('piece-three-questions', 'tt', '2026-12-17', 'draft'),
  out('out-nt-youtube', 'piece-ai-tutors', 'youtube', 'YouTube', '2026-12-22T19:00', 'draft'),
  out('out-nt-vertical', 'piece-ai-tutors', 'tiktok', 'Vertical cut', undefined, 'draft', { kind: 'vertical-cut' }),
  out('out-yd-linkedin', 'piece-year-daily', 'linkedin', 'LinkedIn', undefined, 'draft'),
  out('out-yd-medium', 'piece-year-daily', 'medium', 'Medium cross-post', undefined, 'draft', { kind: 'crosspost', linksTo: 'out-yd-linkedin' }),
  out('out-no-medium', 'piece-pytorch-mlx', 'medium', 'Medium', undefined, 'draft'),
  ...vertical('piece-dot-product', 'sc', '2026-12-20', 'draft'),
  out('out-ds-instagram', 'piece-desk-setup', 'instagram', 'Instagram', '2026-12-28T12:00', 'draft'),
  backpropYoutube,
  ...vertical('piece-backprop', 'mr', '2026-12-19', 'ready', 'vertical-cut').map((o) => ({ ...o, cut: { from: '03:02', to: '03:47' }, ...MR_VERTICAL[o.platform] })),
  teaser,
  out('out-sub-linkedin', 'piece-subscriptions', 'linkedin', 'LinkedIn', '2026-12-15T08:30', 'reminder-set'),
  out('out-dt-instagram', 'piece-formula-wall', 'instagram', 'Instagram', '2026-12-09T12:00', 'posted', { postedAt: '2026-12-09T12:04' }),
  ...vertical('piece-academy-day', 'pg', '2026-12-10', 'posted').map((o) => ({ ...o, postedAt: o.scheduledAt })),
];

const block = (id: string, pieceId: string, kind: WorkBlock['kind'], date: string, hours: number, time?: string, label?: string): WorkBlock => ({
  id, pieceId, kind, date, hours, time, label,
});

export const blocks: WorkBlock[] = [
  block('wb-mr-broll', 'piece-backprop', 'broll', '2026-12-11', 1, '07:00', '2 B-roll shots'),
  block('wb-mr-edit-1', 'piece-backprop', 'edit', '2026-12-14', 2),
  block('wb-mr-edit-2', 'piece-backprop', 'edit', '2026-12-15', 2),
  block('wb-mr-edit-3', 'piece-backprop', 'edit', '2026-12-16', 2),
  block('wb-mr-export', 'piece-backprop', 'export-due', '2026-12-17', 0, '18:00'),
  block('wb-sc-shoot', 'piece-dot-product', 'shoot', '2026-12-14', 1.5, '07:00'),
  block('wb-sc-edit', 'piece-dot-product', 'edit', '2026-12-15', 1.5),
  block('wb-nt-shoot', 'piece-ai-tutors', 'shoot', '2026-12-17', 4, '09:00'),
  block('wb-nt-edit-1', 'piece-ai-tutors', 'edit', '2026-12-20', 3),
  block('wb-nt-edit-2', 'piece-ai-tutors', 'edit', '2026-12-21', 3),
  block('wb-nt-edit-3', 'piece-ai-tutors', 'edit', '2026-12-22', 2),
  block('wb-nt-export', 'piece-ai-tutors', 'export-due', '2026-12-22', 0, '12:00'),
  block('wb-ds-shoot', 'piece-desk-setup', 'shoot', '2026-12-19', 1, '10:00', '12 frames'),
];

export const tasks: Task[] = [
  { id: 'task-mr-broll', pieceId: 'piece-backprop', title: 'Film the 2 missing B-roll shots', due: '2026-12-11T07:00', done: false, blocks: 'wb-mr-export', source: { kind: 'agent' } },
  { id: 'task-mr-link', pieceId: 'piece-backprop', outputId: 'out-mr-teaser', title: 'Add the YouTube link to the LinkedIn teaser', due: '2026-12-18T19:00', done: false, source: { kind: 'agent' } },
  { id: 'task-sc-pin', pieceId: 'piece-dot-product', outputId: 'out-sc-tiktok', title: 'Pin a comment with the notebook link', due: '2026-12-20T12:30', done: false, source: { kind: 'script-line', blockId: 'sb-sc-08' } },
  { id: 'task-pg-pin', pieceId: 'piece-academy-day', outputId: 'out-pg-tiktok', title: 'Pin a comment with the application link', due: '2026-12-10T12:30', done: false, source: { kind: 'script-line', blockId: 'sb-pg-04' } },
];
