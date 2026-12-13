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
    { id: 'pillar-habits', name: 'Remote work habits', description: 'How I work from home, and what actually sticks' },
    { id: 'pillar-desk', name: 'Desk setups', description: 'Budget desks, gear and before-and-afters' },
    { id: 'pillar-tools', name: 'Tools, tested', description: 'Apps and tools I used for a month before saying anything' },
  ],
  guardrails: [
    'Say when a product was sent for free',
    'No affiliate links without saying so',
    'Never name clients or employers',
    'Only numbers I measured or can cite',
  ],
  patterns: PATTERNS,
};

export const emptyStrategy: Strategy = { pillars: [], guardrails: [], patterns: PATTERNS };

const AT = '2026-12-12T07:05';
const brief = (b: Partial<IdeaBrief>): IdeaBrief => ({ sources: [], learnFrom: [], needs: [], sequels: [], ...b });
const idea = (i: Omit<Idea, 'listIds' | 'createdBy' | 'createdAt' | 'brief' | 'notes'> & Partial<Idea>): Idea => ({
  listIds: ['list-bangers'], createdBy: 'agent', createdAt: AT, brief: brief({}), notes: '', ...i,
});

export const ideaLists: IdeaList[] = [
  { id: 'list-bangers', name: "This week's bangers", description: "From this morning's finds, tied to your pillars", createdBy: 'agent', createdAt: AT },
];

export const ideas: Idea[] = [
  idea({
    id: 'idea-four-day',
    title: 'What changed when people tried a four-day week',
    suggestedFormat: 'short',
    pillarId: 'pillar-habits',
    patternId: 'pattern-number',
    whyNow: { text: '400 upvotes in a day', source: 'r/WorkFromHome', at: '2026-12-12T07:00', findIds: ['find-four-day'] },
    findIds: ['find-four-day'],
    brief: brief({
      sources: [{ id: 'src-fd-1', title: 'r/WorkFromHome: People who tried a four-day week, and what changed', note: 'The find this came from' }],
      sequels: ['What I would do with a fifth day off'],
    }),
  }),
  idea({
    id: 'idea-calendar-article',
    title: "Calendar apps now plan your day. Here's what I'd keep",
    suggestedFormat: 'article',
    pillarId: 'pillar-tools',
    patternId: 'pattern-news',
    whyNow: { text: 'New in Calendar and note tools, one of your topics', source: 'The Verge', at: '2026-12-12T07:00', findIds: ['find-calendar-auto'] },
    findIds: ['find-calendar-auto'],
  }),
  idea({
    id: 'idea-desk-300',
    title: "A desk under $300 that doesn't look cheap",
    // One story that could be told twice: a carousel, and maybe a short.
    suggestedFormat: 'carousel',
    notes: 'Could also be a 60-second short of the same desk.',
    pillarId: 'pillar-desk',
    patternId: 'pattern-tested',
    whyNow: { text: 'Your desk posts got 3x the saves of everything else this month', source: 'Your Results', at: '2026-12-12T07:00', findIds: ['find-desk-300'] },
    findIds: ['find-desk-300'],
    brief: brief({
      sources: [
        { id: 'src-d-1', title: "r/battlestations: A desk under $300 that doesn't look cheap", note: 'The find this came from' },
        { id: 'src-d-2', title: 'Your Results: desk posts got 3x the saves this month', note: '5 desk posts, 9 others' },
      ],
      learnFrom: [{ id: 'lf-d-1', title: 'Wirecutter: the best cheap office chairs', why: 'Check your chair price before slide 6', done: false }],
      needs: [
        { id: 'nd-d-1', text: 'Shoot six photos from the same angle at the same time of day', done: false },
        { id: 'nd-d-2', text: 'List the price of every item', done: true },
      ],
      sequels: ['The same desk, one year later', 'Three desk upgrades under $50'],
    }),
  }),
  idea({
    id: 'idea-calendar-video',
    title: 'I let my calendar plan itself for a month',
    suggestedFormat: 'long-video',
    pillarId: 'pillar-tools',
    patternId: 'pattern-tested',
    whyNow: { text: 'New in Calendar and note tools, one of your topics', source: 'The Verge', at: '2026-12-12T07:00', findIds: ['find-calendar-auto'] },
    findIds: ['find-calendar-auto'],
  }),
  idea({
    id: 'idea-monitor-arm',
    title: 'Monitor arm or riser? I tried both for a week',
    suggestedFormat: 'short',
    pillarId: 'pillar-desk',
    patternId: 'pattern-side',
    whyNow: { text: 'In Desks on a budget, one of your topics · 320 upvotes in a day', source: 'r/battlestations', at: '2026-12-12T07:00', findIds: ['find-today-10'] },
    findIds: ['find-today-10'],
  }),
  idea({
    id: 'idea-phone-room',
    title: 'Phone in another room: what 30 days did to my focus',
    suggestedFormat: 'short',
    pillarId: 'pillar-habits',
    patternId: 'pattern-tested',
    whyNow: { text: 'In Focus and attention, one of your topics', source: 'r/productivity', at: '2026-12-12T07:00', findIds: ['find-today-15'] },
    findIds: ['find-today-15'],
  }),
];

const PILLAR_FOR_TOPIC: Record<string, string> = { 'topic-remote': 'pillar-habits', 'topic-focus': 'pillar-habits', 'topic-desk': 'pillar-desk', 'topic-tools': 'pillar-tools' };

/**
 * Every piece belongs to an idea. The seed's board and history pieces came before ideas did,
 * so each gets the idea it would have come from (`piece.ideaId`): same title, already made.
 */
export const ideasForPieces = (pieces: Piece[]): Idea[] =>
  pieces.map((p) => ({
    id: p.ideaId, title: p.title, notes: '', suggestedFormat: p.format, listIds: [], findIds: p.findIds, pillarId: p.topicId ? PILLAR_FOR_TOPIC[p.topicId] : undefined,
    brief: brief({}), createdBy: p.createdBy, createdAt: '2026-12-01T09:00',
  }));
