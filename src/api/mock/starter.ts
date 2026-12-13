// A starter script for a format, written by the scripted agent. Honest: it never invents results
// or numbers, and leaves [brackets] where only the creator knows the answer. It's the agent's
// text, so the agent can still refine it until the user types in a line.
import type { Format, ID, Idea, ScriptBlock } from '../../domain/types';

const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const strip = (s: string) => s.replace(/[.?!]+$/, '');

const HOOKS: Record<string, (t: string) => string> = {
  'pattern-news': (t) => `${strip(t)}. Here's what it means for you.`,
  'pattern-number': (t) => `One number stood out: [the number]. ${strip(t)}.`,
  'pattern-contrarian': (t) => `Most advice says the opposite. ${strip(t)}.`,
  'pattern-tested': (t) => `I tried it so you don't have to: ${lc(strip(t))}.`,
  'pattern-side': (t) => `I'll pick a side: ${lc(strip(t))}.`,
};

/** The sections each format starts with: headings, each with a line to fill. */
const OUTLINE: Record<Format, (idea: Idea) => [string, string[]][]> = {
  short: () => [['What happened', ['[What you did, in one sentence.]', '[What surprised you.]', "[What you'd tell a friend.]"]]],
  'long-video': (i) => [
    ['The setup', [`What I tried and why now${i.whyNow ? `: ${i.whyNow.text}` : ''}. [Your own reason.]`]],
    ['What happened', ['[Moment 1.]', '[Moment 2.]', '[Moment 3.]']],
    ["What I'd keep", ["[What you'd keep, and what you'd drop.]"]],
  ],
  article: (i) => [
    ['Why this came up now', [i.whyNow ? `${i.whyNow.text} (${i.whyNow.source}). [Why it matters to you.]` : '[Why it matters now.]']],
    ['What I tried', ['[Your own example.]']],
    ['What worked', ['[What worked, and how you know.]']],
    ["What I'd skip", ['[What to skip.]']],
  ],
  carousel: () => [
    ['Slides', ['Slide 1: the promise, in under ten words.', 'Slides 2 to 5: one point per slide, each with a number or a photo you took. [Your points.]', 'Last slide: the takeaway and the close question.']],
  ],
  photo: () => [['The photo', ['[What the photo shows, in one line.]']]],
};

export function starterScript(idea: Idea, format: Format, newId: (p: string) => ID): ScriptBlock[] {
  const block = (b: Partial<ScriptBlock>): ScriptBlock => ({ id: newId('sb'), audio: '', author: 'agent', userEdited: false, ...b });
  const hook = (HOOKS[idea.patternId ?? 'pattern-tested'] ?? HOOKS['pattern-tested'])?.(idea.title) ?? idea.title;
  const close = idea.patternId === 'pattern-side' ? 'Which side are you on?' : 'What would you do differently?';
  return [
    block({ section: 'Hook' }),
    block({ audio: hook }),
    ...OUTLINE[format](idea).flatMap(([section, lines]) => [block({ section }), ...lines.map((audio) => block({ audio }))]),
    block({ section: 'Close' }),
    block({ audio: close }),
  ];
}
