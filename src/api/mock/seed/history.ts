import type { Output, Piece, Result } from '../../../domain/types';

// Published pieces from 13 Nov to 4 Dec, with 48-hour numbers typed in. They are
// older than the board's 7-day Published window, so they live in Results only.
// Together with the formula wall and the academy day, they back the three insights:
//   math posts get 3x the saves (5 math, 9 others)
//   Reels gets the saves, TikTok gets the views (4 vertical videos)
//   LinkedIn before 9:00 gets twice the comments (6 before, 5 after)

type Nums = [views: number, likes: number, saves: number, comments: number, follows: number];
type Post = [platform: Output['platform'], time: string, nums?: Nums, kind?: Output['kind']];
type Row = [id: string, title: string, format: Piece['format'], topicId: string, date: string, posts: Post[]];

const rows: Row[] = [
  ['matmul', 'Matrix multiplication in 8 slides', 'carousel', 'topic-math', '2026-11-18', [
    ['instagram', '12:00', [1900, 220, 80, 9, 12]],
    ['linkedin', '08:00', [1200, 40, 10, 14, 3], 'text-post'],
  ]],
  ['gradient', 'The gradient, drawn as a hill', 'short', 'topic-math', '2026-11-25', [
    ['tiktok', '12:00', [9800, 610, 50, 32, 40]],
    ['reels', '12:00', [4100, 380, 90, 20, 25]],
    ['shorts', '18:00', [2600, 120, 5, 4, 6]],
    ['linkedin', '08:20', [900, 30, 5, 12, 2], 'text-post'],
  ]],
  ['linalg', 'Relearning linear algebra, six months in', 'article', 'topic-math', '2026-11-20', [['linkedin', '08:15', [1600, 70, 60, 16, 5]]]],
  ['matrix', 'Three ways to see a matrix', 'photo', 'topic-math', '2026-12-02', [['instagram', '12:00', [2100, 260, 105, 11, 9]]]],
  ['paper', 'How I read a paper in 20 minutes', 'short', 'topic-ai', '2026-11-14', [
    ['tiktok', '12:00', [6400, 350, 10, 20, 15]],
    ['reels', '12:00', [2800, 210, 22, 11, 8]],
    ['shorts', '18:00', [1500, 60, 2, 2, 3]],
    ['linkedin', '08:45', [800, 25, 6, 10, 1], 'text-post'],
  ]],
  ['quit-tool', 'The AI tool I quit', 'short', 'topic-ai', '2026-12-04', [
    ['tiktok', '12:00', [5900, 300, 8, 18, 12]],
    ['reels', '12:00', [2500, 190, 20, 9, 7]],
    ['shorts', '18:00', [1200, 40, 2, 1, 2]],
    ['linkedin', '19:00', [700, 20, 5, 5, 1], 'text-post'],
  ]],
  ['between', 'What AI engineers do between models', 'article', 'topic-engineer', '2026-11-13', [['linkedin', '08:30', [1400, 60, 25, 15, 4]]]],
  ['interviews', 'What I learned from a week of user interviews', 'article', 'topic-academy', '2026-11-16', [['linkedin', '12:00', [1300, 55, 45, 7, 3]]]],
  ['pairing', 'My pair programming rules', 'article', 'topic-academy', '2026-11-23', [['linkedin', '17:00', [1100, 45, 30, 6, 2]]]],
  ['experiments', 'Saying no to one more experiment', 'article', 'topic-engineer', '2026-11-27', [['linkedin', '08:00', [1700, 80, 40, 17, 6]]]],
  ['swift', 'Learning Swift, honestly', 'article', 'topic-academy', '2026-12-01', [['linkedin', '13:00', [1000, 40, 35, 8, 2]]]],
  ['runs', 'Check your training runs twice a day', 'article', 'topic-engineer', '2026-12-03', [['linkedin', '18:00', [1200, 50, 35, 7, 3]]]],
];

const LABELS: Record<Output['platform'], string> = {
  youtube: 'YouTube', tiktok: 'TikTok', reels: 'Reels', shorts: 'Shorts', instagram: 'Instagram', linkedin: 'LinkedIn', medium: 'Medium',
};

const result = (outputId: string, enteredAt: string, [views, likes, saves, comments, follows]: Nums): Result => ({
  outputId, enteredAt, views, likes, saves, comments, follows,
});

export const historyPieces: Piece[] = rows.map(([id, title, format, topicId, date]) => ({
  id: `piece-h-${id}`,
  ideaId: `idea-h-${id}`,
  title,
  format,
  stage: 'published',
  targetDate: date,
  scriptStyle: format === 'photo' ? 'none' : 'doc',
  hasShotList: format === 'short' || format === 'photo',
  findIds: [],
  topicId,
  createdBy: 'user',
}));

export const historyOutputs: Output[] = [];
export const results: Result[] = [];

for (const [id, , , , date, posts] of rows) {
  for (const [platform, time, nums, kind = 'main'] of posts) {
    const outputId = `out-h-${id}-${platform}`;
    const at = `${date}T${time}`;
    historyOutputs.push({
      id: outputId,
      pieceId: `piece-h-${id}`,
      platform,
      kind,
      label: kind === 'text-post' ? 'LinkedIn text post' : LABELS[platform],
      scheduledAt: at,
      postedAt: at,
      status: 'posted',
    });
    if (nums) results.push(result(outputId, at.replace(/T.*/, 'T20:00'), nums));
  }
}

// This week's published pieces (in pieces.ts). The academy day's Shorts numbers aren't in yet.
results.push(
  result('out-dt-instagram', '2026-12-11T12:30', [2400, 310, 120, 18, 22]),
  result('out-pg-tiktok', '2026-12-12T07:40', [7200, 400, 12, 25, 18]),
  result('out-pg-reels', '2026-12-12T07:41', [3100, 260, 18, 14, 10]),
);
