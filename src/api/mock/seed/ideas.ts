import type { Idea, IdeaBrief, IdeaList, Piece, Strategy } from '../../../domain/types';

/** General engagement patterns: the agent's advice, not learned from anyone's numbers. */
export const PATTERNS: Strategy['patterns'] = [
  { id: 'pattern-news', name: 'Explain the news', why: 'People saw the headline and want it decoded', rule: 'Post within 2 to 3 days, while it is still in feeds' },
  { id: 'pattern-number', name: 'Surprising number', why: 'One unexpected figure stops the scroll', rule: 'Put the number in the first line' },
  { id: 'pattern-contrarian', name: 'Contrarian with receipts', why: 'Disagreement drives comments', rule: 'Cite the source; argue the idea, never attack people' },
  { id: 'pattern-tested', name: 'I tested it', why: 'Proof beats opinion, and few people do it', rule: 'Show your real result, even if it is boring' },
  { id: 'pattern-side', name: 'Take a side', why: 'A clear stance invites replies', rule: 'End with a question people want to answer' },
];

export const seedStrategy: Strategy = {
  pillars: [
    { id: 'pillar-engineer', name: 'Life as an AI engineer', description: 'What the job is like, beyond the model' },
    { id: 'pillar-math', name: 'Math, drawn', description: 'The math behind machine learning, as pictures first' },
    { id: 'pillar-ai', name: 'AI and ML, explained', description: 'Models, papers and tools, in plain words' },
    { id: 'pillar-academy', name: 'Apple Developer Academy', description: 'Learning to build apps with other people' },
  ],
  guardrails: [
    'Say when a tool was given to me for free',
    'No affiliate links without saying so',
    'Never share client or employer data',
    'Only numbers I measured or can cite',
  ],
  patterns: PATTERNS,
};

export const emptyStrategy: Strategy = { pillars: [], guardrails: [], patterns: PATTERNS };

const AT = '2026-12-12T07:05';
const brief = (b: Partial<IdeaBrief>): IdeaBrief => ({ prep: [], sources: [], ...b });
const idea = (i: Omit<Idea, 'listIds' | 'createdBy' | 'createdAt' | 'brief' | 'notes'> & Partial<Idea>): Idea => ({
  listIds: ['list-bangers'], createdBy: 'agent', createdAt: AT, brief: brief({}), notes: '', ...i,
});

export const ideaLists: IdeaList[] = [
  { id: 'list-bangers', name: "This week's ideas", description: "From this morning's finds, tied to your pillars", createdBy: 'agent', createdAt: AT },
];

export const ideas: Idea[] = [
  idea({
    id: 'idea-engineer-week',
    title: 'What AI engineers actually spend their week on',
    suggestedFormat: 'short',
    pillarId: 'pillar-engineer',
    patternId: 'pattern-number',
    whyNow: { text: '400 upvotes in a day', source: 'r/cscareerquestions', at: '2026-12-12T07:00', findIds: ['find-engineer-week'] },
    findIds: ['find-engineer-week'],
    brief: brief({
      sources: [{ id: 'src-fd-1', title: 'r/cscareerquestions: What does your week as an AI engineer really look like?', note: 'The find this came from', url: 'https://www.reddit.com/r/cscareerquestions/' }],
    }),
  }),
  idea({
    id: 'idea-small-models',
    title: "Small models now run on your laptop. Here's what I'd use them for",
    suggestedFormat: 'article',
    pillarId: 'pillar-ai',
    patternId: 'pattern-news',
    whyNow: { text: 'New in AI and machine learning, one of your topics', source: 'Hacker News', at: '2026-12-12T07:00', findIds: ['find-small-models'] },
    findIds: ['find-small-models'],
  }),
  idea({
    id: 'idea-eigenvectors',
    title: "Eigenvectors, explained in six drawings",
    // One story that could be told twice: a carousel, and maybe a short.
    suggestedFormat: 'carousel',
    notes: 'Could also be a 60-second short of the same drawings.',
    pillarId: 'pillar-math',
    patternId: 'pattern-tested',
    whyNow: { text: 'Your math posts got 3x the saves of everything else this month', source: 'Your Results', at: '2026-12-12T07:00', findIds: ['find-eigenvectors'] },
    findIds: ['find-eigenvectors'],
    brief: brief({
      sources: [
        { id: 'src-d-1', title: "r/learnmath: Eigenvectors, explained in six drawings", note: 'The find this came from', url: 'https://www.reddit.com/r/learnmath/' },
        { id: 'src-d-2', title: 'Your Results: math posts got 3x the saves this month', note: '5 math posts, 9 others' },
      ],
      prep: [
        { id: 'prep-d-1', text: 'Watch 3Blue1Brown on eigenvectors', note: 'Check my slide 4 against it', url: 'https://www.3blue1brown.com/', done: false },
        { id: 'prep-d-2', text: 'Draw all six on the same grid, at the same scale', done: false },
        { id: 'prep-d-3', text: 'Pick a 2 by 2 matrix with friendly numbers', done: true },
      ],
    }),
  }),
  idea({
    id: 'idea-study-agent',
    title: 'I let an AI agent run my study plan for a month',
    suggestedFormat: 'long-video',
    pillarId: 'pillar-ai',
    patternId: 'pattern-tested',
    whyNow: { text: 'New in AI and machine learning, one of your topics', source: 'Hacker News', at: '2026-12-12T07:00', findIds: ['find-small-models'] },
    findIds: ['find-small-models'],
  }),
  idea({
    id: 'idea-math-first',
    title: 'Math first or code first? I tried both for a week',
    suggestedFormat: 'short',
    pillarId: 'pillar-math',
    patternId: 'pattern-side',
    whyNow: { text: 'In Math for machine learning, one of your topics · 320 upvotes in a day', source: 'r/learnmath', at: '2026-12-12T07:00', findIds: ['find-today-10'] },
    findIds: ['find-today-10'],
  }),
  idea({
    id: 'idea-academy-prep',
    title: "How I'd prepare for the Apple Developer Academy",
    suggestedFormat: 'short',
    pillarId: 'pillar-academy',
    patternId: 'pattern-tested',
    whyNow: { text: 'In Apple Developer Academy, one of your topics', source: 'r/swift', at: '2026-12-12T07:00', findIds: ['find-today-15'] },
    findIds: ['find-today-15'],
  }),
];

const PILLAR_FOR_TOPIC: Record<string, string> = { 'topic-engineer': 'pillar-engineer', 'topic-academy': 'pillar-academy', 'topic-math': 'pillar-math', 'topic-ai': 'pillar-ai' };

/**
 * Every piece belongs to an idea. The seed's board and history pieces came before ideas did,
 * so each gets the idea it would have come from (`piece.ideaId`): same title, already made.
 */
export const ideasForPieces = (pieces: Piece[]): Idea[] =>
  pieces.map((p) => ({
    id: p.ideaId, title: p.title, notes: '', suggestedFormat: p.format, listIds: [], findIds: p.findIds, pillarId: p.topicId ? PILLAR_FOR_TOPIC[p.topicId] : undefined,
    brief: brief({}), createdBy: p.createdBy, createdAt: '2026-12-01T09:00',
  }));
