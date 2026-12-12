// Scripted research for the demo. Phase 4 replaces this with the agent's web tools.
// Briefs keep a short summary and source names, never full pages.

interface Scripted { sources: { name: string; pages: number }[]; findings: { text: string; sourceCount: number }[] }

const BRIEFS: { match: RegExp; brief: Scripted }[] = [
  {
    match: /four-day|4-day|four day/i,
    brief: {
      sources: [
        { name: 'r/WorkFromHome thread', pages: 3 },
        { name: 'Remote Weekly newsletter', pages: 2 },
        { name: 'UK four-day week pilot summary', pages: 4 },
        { name: 'r/digitalnomad thread', pages: 2 },
        { name: 'Two personal blogs', pages: 2 },
        { name: 'A podcast episode page', pages: 1 },
      ],
      findings: [
        { text: 'Most people who tried it kept the same output, with Fridays off rather than shorter days.', sourceCount: 4 },
        { text: 'The usual reason people went back was meetings spilling into the fifth day.', sourceCount: 3 },
        { text: 'A few creators batch their content on the first day to protect the long weekend.', sourceCount: 2 },
      ],
    },
  },
  {
    match: /desk|chair|monitor|lamp/i,
    brief: {
      sources: [
        { name: 'r/battlestations threads', pages: 4 },
        { name: 'Wirecutter guide', pages: 2 },
        { name: 'r/malelivingspace thread', pages: 2 },
        { name: 'Three product pages', pages: 3 },
        { name: 'A budget setup video description', pages: 1 },
      ],
      findings: [
        { text: 'The setups people praise spend most on the chair and the least on the desk itself.', sourceCount: 3 },
        { text: 'Cable management and one lamp change how a cheap desk looks more than anything else.', sourceCount: 4 },
        { text: 'Secondhand office furniture comes up as the best value in most threads.', sourceCount: 2 },
      ],
    },
  },
];

/** What a "Research: …" question finds. Unknown topics get an honest general brief. */
export function scriptedResearch(question: string): Scripted {
  return (
    BRIEFS.find((b) => b.match.test(question))?.brief ?? {
      sources: [
        { name: 'Three Reddit threads', pages: 4 },
        { name: 'Two blog posts', pages: 2 },
        { name: 'A newsletter issue', pages: 2 },
        { name: 'A forum discussion', pages: 3 },
        { name: 'A news article', pages: 1 },
      ],
      findings: [
        { text: 'Most of what I found is personal experience, not data.', sourceCount: 4 },
        { text: 'People disagree on the details. The posts that did best gave one clear rule to follow.', sourceCount: 3 },
        { text: 'The newest source is from this week, so the topic is still being talked about.', sourceCount: 1 },
      ],
    }
  );
}
