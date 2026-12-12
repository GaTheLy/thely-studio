import type { PlanIdea } from '../../domain/planner';

/** What the scripted agent proposes from this morning's top finds (M4 uses this for "Plan next week"). */
export const WEEK_IDEAS: PlanIdea[] = [
  { title: 'What changed when people tried a four-day week', format: 'short', platforms: ['tiktok', 'reels', 'shorts'], findIds: ['find-four-day'] },
  { title: "Calendar apps now plan your day. Here's what I'd keep", format: 'article', platforms: ['linkedin'], findIds: ['find-calendar-auto'] },
  {
    title: "A desk under $300 that doesn't look cheap",
    format: 'carousel',
    platforms: ['instagram'],
    findIds: ['find-desk-300'],
    extraOutputs: [{ platform: 'linkedin', kind: 'text-post', label: 'LinkedIn text post' }],
  },
  { title: 'I let my calendar plan itself for a month', format: 'long-video', platforms: ['youtube'], findIds: ['find-calendar-auto'] },
];
