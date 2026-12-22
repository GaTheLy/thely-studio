// Scripted research for the demo. Phase 4 replaces this with the agent's web tools.
// Briefs keep a short summary and source names, never full pages.

interface Scripted { sources: { name: string; pages: number }[]; findings: { text: string; sourceCount: number }[] }

const BRIEFS: { match: RegExp; brief: Scripted }[] = [
  {
    match: /ai engineer|engineers? (really |actually )?(do|spend)/i,
    brief: {
      sources: [
        { name: 'r/cscareerquestions thread', pages: 3 },
        { name: 'An engineering newsletter', pages: 2 },
        { name: 'A public survey of ML engineers', pages: 4 },
        { name: 'r/MachineLearning thread', pages: 2 },
        { name: 'Two personal blogs', pages: 2 },
        { name: 'A podcast episode page', pages: 1 },
      ],
      findings: [
        { text: 'Most people say cleaning and checking data takes more of the week than training.', sourceCount: 4 },
        { text: 'Talking to the people who will use the model comes up as the part nobody warned them about.', sourceCount: 3 },
        { text: 'A few keep one day free of new experiments, to write down what they learned.', sourceCount: 2 },
      ],
    },
  },
  {
    match: /eigen|matri|vector|algebra|math/i,
    brief: {
      sources: [
        { name: 'r/learnmath threads', pages: 4 },
        { name: 'An open textbook chapter', pages: 2 },
        { name: 'r/math thread', pages: 2 },
        { name: 'Three lecture notes', pages: 3 },
        { name: 'A video description', pages: 1 },
      ],
      findings: [
        { text: 'The explanations people praise start with a picture, not with the characteristic equation.', sourceCount: 3 },
        { text: "Showing the arrows that don't turn helps more people than any formula.", sourceCount: 4 },
        { text: 'Most threads suggest working one 2 by 2 example by hand first.', sourceCount: 2 },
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
