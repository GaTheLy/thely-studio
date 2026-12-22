import type { PlanIdea } from '../../domain/planner';

/** What the scripted agent proposes from this morning's top finds (M4 uses this for "Plan next week"). */
export const WEEK_IDEAS: PlanIdea[] = [
  { title: 'What AI engineers actually spend their week on', format: 'short', platforms: ['tiktok', 'reels', 'shorts'], findIds: ['find-engineer-week'] },
  { title: "Small models now run on your laptop. Here's what I'd use them for", format: 'article', platforms: ['linkedin'], findIds: ['find-small-models'] },
  {
    title: "Eigenvectors, explained in six drawings",
    format: 'carousel',
    platforms: ['instagram'],
    findIds: ['find-eigenvectors'],
    extraOutputs: [{ platform: 'linkedin', kind: 'text-post', label: 'LinkedIn text post' }],
  },
  { title: 'I let an AI agent run my study plan for a month', format: 'long-video', platforms: ['youtube'], findIds: ['find-small-models'] },
];
