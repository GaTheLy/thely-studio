// The scripted agent inside one idea's thread: research, hooks, main content, caption.
import { FORMAT_NAMES } from '../../domain/format';
import { BRIEF_LABELS, briefFields } from '../../domain/ideas';
import type { BriefKey } from '../../domain/types';
import { research, type IdeasCtx } from './agentIdeas';
import { caption, hookOptions, mainContent } from './briefWriter';
import { writeBrief } from './toolsIdeas';

const HELP = 'On this idea I can research it, refine the hook, write the main content or draft the caption. Try "Research this" or "Give me three hooks".';

const suggestedNote = (keys: BriefKey[]) =>
  keys.length ? ` You'd already edited ${keys.map((k) => BRIEF_LABELS[k].toLowerCase()).join(' and ')}, so I left a suggestion there instead.` : '';

/**
 * `idea:<ideaId>:<formatId>`: the format whose brief is open. The conversation is the idea's
 * (`idea:<ideaId>`), shared by its formats; brief writing goes to the open format.
 */
export async function replyIdea(ctx: IdeasCtx, target: string, text: string) {
  const [, ideaId = '', formatId] = target.split(':');
  const thread = `idea:${ideaId}`;
  const idea = ctx.store.read().ideas[ideaId];
  if (!idea) return ctx.say(thread, "I can't find this idea any more. It may have been removed.");
  const fmt = idea.formats.find((f) => f.id === formatId) ?? idea.formats[0];
  if (!fmt && !/research|look into|dig into|find out/i.test(text)) return ctx.say(thread, 'This idea has no format yet. Add one on the idea page, and I can write its brief.');
  const name = fmt ? FORMAT_NAMES[fmt.format].toLowerCase() : '';

  if (/research|look into|dig into|find out/i.test(text)) return research(ctx, thread, idea.title, ideaId);

  if (/hook/i.test(text)) {
    const options = hookOptions(idea);
    const { change, suggested } = writeBrief(ctx.store, ideaId, { fields: { hook: options[0] ?? idea.title }, hookOptions: options }, { tool: 'propose_variations', summary: 'Three hooks', detail: `Hook for the ${name} · pick one under the field` }, fmt?.id);
    return ctx.say(thread, `Here are three hooks for the ${name}, one per pattern, the idea's own pattern first. Pick one under the Hook field, or edit it.${suggestedNote(suggested)}`, [change.id]);
  }

  if (/caption/i.test(text)) {
    const { change, suggested } = writeBrief(ctx.store, ideaId, { fields: { caption: fmt ? caption(idea, fmt, ctx.store.read().settings.strategy) : idea.title } }, { tool: 'write_brief', summary: 'Caption drafted', detail: `Caption for the ${name} · from the hook and close` }, fmt?.id);
    return ctx.say(thread, `I drafted the ${name}'s caption from its hook and close question. The parts in brackets are yours to fill: I don't know your result.${suggestedNote(suggested)}`, [change.id]);
  }

  if (/main content|story|outline|script|write|brief|draft|points/i.test(text)) {
    if (!fmt) return ctx.say(thread, 'This idea has no format yet. Add one on the idea page, and I can write its brief.');
    const fields = mainContent(idea, fmt.format);
    const keys = (Object.keys(fields) as BriefKey[]).filter((k) => briefFields(fmt.format).includes(k));
    const write = Object.fromEntries(keys.map((k) => [k, fields[k] ?? ''])) as Partial<Record<BriefKey, string>>;
    const { change, suggested } = writeBrief(ctx.store, ideaId, { fields: write }, { tool: 'write_brief', summary: 'Main content written', detail: `${FORMAT_NAMES[fmt.format]}: ${keys.map((k) => BRIEF_LABELS[k]).join(', ')}` }, fmt.id);
    return ctx.say(thread, `For the ${name}, I wrote ${keys.map((k) => BRIEF_LABELS[k].toLowerCase()).join(', ')}. The brackets mark what only you know, like your own result.${suggestedNote(suggested)}`, [change.id]);
  }

  await ctx.say(thread, HELP);
}
