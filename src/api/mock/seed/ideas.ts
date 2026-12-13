import type { FormatBrief, Idea, IdeaBrief, IdeaFormat, IdeaList, Output, Piece, Strategy } from '../../../domain/types';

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
const agent = (text: string) => ({ text, author: 'agent' as const, userEdited: false });
const brief = (b: Partial<IdeaBrief>): IdeaBrief => ({ sources: [], learnFrom: [], needs: [], sequels: [], ...b });
const fmt = (id: string, format: IdeaFormat['format'], platforms: IdeaFormat['platforms'], b: Partial<FormatBrief> = {}): IdeaFormat => ({ id, format, platforms, brief: { fields: {}, ...b } });
const idea = (i: Omit<Idea, 'listIds' | 'createdBy' | 'createdAt' | 'brief'> & Partial<Idea>): Idea => ({
  listIds: ['list-bangers'], createdBy: 'agent', createdAt: AT, brief: brief({}), ...i,
});

export const ideaLists: IdeaList[] = [
  { id: 'list-bangers', name: "This week's bangers", description: "From this morning's finds, tied to your pillars", createdBy: 'agent', createdAt: AT },
];

export const ideas: Idea[] = [
  idea({
    id: 'idea-four-day',
    title: 'What changed when people tried a four-day week',
    formats: [fmt('fmt-four-day-short', 'short', ['tiktok', 'reels', 'shorts'], {
      fields: {
        hook: agent('People who tried a four-day week are comparing notes. Here is what they say changed.'),
        close: agent('Would you take Fridays off for the same pay and the same work?'),
      },
    })],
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
    formats: [fmt('fmt-calendar-article', 'article', ['linkedin'])],
    pillarId: 'pillar-tools',
    patternId: 'pattern-news',
    whyNow: { text: 'New in Calendar and note tools, one of your topics', source: 'The Verge', at: '2026-12-12T07:00', findIds: ['find-calendar-auto'] },
    findIds: ['find-calendar-auto'],
  }),
  idea({
    id: 'idea-desk-300',
    title: "A desk under $300 that doesn't look cheap",
    // One story, two formats: the carousel has its brief; the short is still empty.
    formats: [
      fmt('fmt-desk-300-carousel', 'carousel', ['instagram', 'linkedin'], {
        fields: {
          hook: { text: 'My whole desk cost less than one nice chair. Here is how it does not look cheap.', author: 'user', userEdited: true },
          story: agent('Slide 1: the whole desk in one photo, the total price in the corner.\n\nSlides 2 to 5: the four things that make it look more expensive than it is: one good lamp, a cable tray, a desk mat, one print on the wall. The price of each.\n\nSlide 6: where I did not save, the chair, and why in one line.'),
          visual: agent('Six slides from the same angle in the same light. Prices bottom right, same font on every slide.'),
          close: agent("What's the one thing you'd spend more on?"),
        },
        hookOptions: [
          { id: 'hk-d1', text: 'A $300 desk setup, slide by slide.' },
          { id: 'hk-d2', text: 'Where to save and where not to on a budget desk.' },
          { id: 'hk-d3', text: 'My whole desk cost less than one nice chair. Here is how it does not look cheap.' },
        ],
      }),
      fmt('fmt-desk-300-short', 'short', ['tiktok', 'reels', 'shorts']),
    ],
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
    formats: [fmt('fmt-calendar-video', 'long-video', ['youtube'])],
    pillarId: 'pillar-tools',
    patternId: 'pattern-tested',
    whyNow: { text: 'New in Calendar and note tools, one of your topics', source: 'The Verge', at: '2026-12-12T07:00', findIds: ['find-calendar-auto'] },
    findIds: ['find-calendar-auto'],
  }),
  idea({
    id: 'idea-monitor-arm',
    title: 'Monitor arm or riser? I tried both for a week',
    formats: [fmt('fmt-monitor-arm', 'short', ['tiktok', 'reels', 'shorts'])],
    pillarId: 'pillar-desk',
    patternId: 'pattern-side',
    whyNow: { text: 'In Desks on a budget, one of your topics · 320 upvotes in a day', source: 'r/battlestations', at: '2026-12-12T07:00', findIds: ['find-today-10'] },
    findIds: ['find-today-10'],
  }),
  idea({
    id: 'idea-phone-room',
    title: 'Phone in another room: what 30 days did to my focus',
    formats: [fmt('fmt-phone-room', 'short', ['tiktok', 'reels', 'shorts'])],
    pillarId: 'pillar-habits',
    patternId: 'pattern-tested',
    whyNow: { text: 'In Focus and attention, one of your topics', source: 'r/productivity', at: '2026-12-12T07:00', findIds: ['find-today-15'] },
    findIds: ['find-today-15'],
  }),
];

const PILLAR_FOR_TOPIC: Record<string, string> = { 'topic-remote': 'pillar-habits', 'topic-focus': 'pillar-habits', 'topic-desk': 'pillar-desk', 'topic-tools': 'pillar-tools' };

/**
 * Every piece belongs to an idea. The seed's board and history pieces came before ideas did,
 * so each gets the idea it would have come from: same title, one format, already a piece.
 */
export function ideasForPieces(pieces: Piece[], outputs: Output[]): { ideas: Idea[]; pieces: Piece[] } {
  const made: Idea[] = [];
  const linked = pieces.map((p) => {
    if (p.ideaId) return p;
    const slug = p.id.replace(/^piece-/, '');
    const ideaId = `idea-${slug}`;
    const formatId = `fmt-${slug}`;
    const platforms = [...new Set(outputs.filter((o) => o.pieceId === p.id && o.kind === 'main').map((o) => o.platform))];
    made.push({
      id: ideaId, title: p.title, listIds: [], findIds: p.findIds, pillarId: p.topicId ? PILLAR_FOR_TOPIC[p.topicId] : undefined,
      formats: [{ id: formatId, format: p.format, platforms, brief: { fields: {} }, pieceId: p.id, startedAt: '2026-12-01T09:00' }],
      brief: brief({}), createdBy: p.createdBy, createdAt: '2026-12-01T09:00',
    });
    return { ...p, ideaId, ideaFormatId: formatId };
  });
  return { ideas: made, pieces: linked };
}
