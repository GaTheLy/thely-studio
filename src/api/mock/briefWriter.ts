// Scripted brief text for the demo agent. Honest: it never invents results or numbers,
// and leaves [placeholders] where only the creator knows the answer.
import type { BriefKey, Format, Idea, IdeaFormat, Strategy } from '../../domain/types';

const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const strip = (s: string) => s.replace(/[.?!]+$/, '');

const HOOKS: Record<string, (t: string) => string> = {
  'pattern-news': (t) => `${strip(t)}. Here's what it means for you.`,
  'pattern-number': (t) => `One number stood out this week: [the number]. ${strip(t)}.`,
  'pattern-contrarian': (t) => `Most advice says the opposite. ${strip(t)}.`,
  'pattern-tested': (t) => `I tried it so you don't have to: ${lc(strip(t))}.`,
  'pattern-side': (t) => `I'll pick a side: ${lc(strip(t))}.`,
};

/** Three hooks: the idea's own pattern first, then two others. */
export function hookOptions(idea: Idea) {
  const order = [idea.patternId ?? 'pattern-tested', ...Object.keys(HOOKS).filter((k) => k !== idea.patternId)];
  return order.slice(0, 3).map((k) => (HOOKS[k] ?? HOOKS['pattern-tested'])?.(idea.title) ?? idea.title);
}

const why = (idea: Idea) => (idea.whyNow ? `${idea.whyNow.text} (${idea.whyNow.source})` : 'why it matters to you now');

/** The main content and the fields around it, by format; only the keys this format uses. */
export function mainContent(idea: Idea, format: Format): Partial<Record<BriefKey, string>> {
  const close = idea.patternId === 'pattern-side' ? 'Which side are you on?' : 'What would you do differently?';
  switch (format) {
    case 'short':
      return {
        story: `Open with the hook in the first two seconds.\n\nThen three beats: what happened, what surprised you, what you'd tell a friend. Use your own result: [what you saw].\n\nPut the close question on screen at the end.`,
        broll: 'Your hands doing the thing; the before and after; one close-up of the detail that matters.',
        close,
      };
    case 'long-video':
      return {
        story: `Cold open: the result first, in one line: [your result].\n\nPart 1, the setup: what you tried and why now: ${why(idea)}.\n\nPart 2, the month in three moments: [moment 1], [moment 2], [moment 3].\n\nPart 3, what you'd keep and what you'd drop.`,
        thumbnail: 'Your face and a one-word verdict, large. No more than three words on it.',
        broll: 'A screen recording of the tool; your desk in the morning; the moment it went wrong.',
        close,
      };
    case 'article':
      return {
        outline: `Why this came up now\nWhat I tried\nWhat worked\nWhat I'd skip`,
        story: `Lead with why it matters now: ${why(idea)}.\n\nThen one paragraph for each part of the outline, each with your own example: [your example].\n\nKeep it under 300 words.`,
        close,
      };
    case 'carousel':
      return {
        story: `Slide 1: the promise, in under ten words.\n\nSlides 2 to 5: one point per slide, each with a number or a photo you took: [your point].\n\nSlide 6: the takeaway and the close question.`,
        visual: 'Same angle, same light and the same font on every slide.',
        close,
      };
    case 'photo':
      return { visual: 'One photo in natural light, the thing itself in focus, nothing else in frame.' };
  }
}

/** A caption from the brief as it stands, checked against the guardrails it can check. */
export function caption(idea: Idea, f: IdeaFormat, strategy: Strategy) {
  const hook = f.brief.fields.hook?.text || idea.title;
  const close = f.brief.fields.close?.text || 'What would you do differently?';
  const free = strategy.guardrails.some((g) => /sent for free/i.test(g)) ? '\n\n[If anything here was sent for free, say so.]' : '';
  return `${strip(hook)}.\n\n[One line on what you found.]\n\n${close}${free}`;
}
