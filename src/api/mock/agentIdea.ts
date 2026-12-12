// The scripted agent inside one idea's thread: research, hooks, main content, caption.
import { BRIEF_LABELS, briefFields } from '../../domain/ideas';
import type { BriefKey } from '../../domain/types';
import { research, type IdeasCtx } from './agentIdeas';
import { caption, hookOptions, mainContent } from './briefWriter';
import { writeBrief } from './toolsIdeas';

const HELP = 'On this idea I can research it, refine the hook, write the main content or draft the caption. Try "Research this" or "Give me three hooks".';

const suggestedNote = (keys: BriefKey[]) =>
  keys.length ? ` You'd already edited ${keys.map((k) => BRIEF_LABELS[k].toLowerCase()).join(' and ')}, so I left a suggestion there instead.` : '';

export async function replyIdea(ctx: IdeasCtx, thread: string, text: string) {
  const ideaId = thread.slice('idea:'.length);
  const idea = ctx.store.read().ideas[ideaId];
  if (!idea) return ctx.say(thread, "I can't find this idea any more. It may have been removed.");

  if (/research|look into|dig into|find out/i.test(text)) return research(ctx, thread, idea.title, ideaId);

  if (/hook/i.test(text)) {
    const options = hookOptions(idea);
    const { change, suggested } = writeBrief(ctx.store, ideaId, { fields: { hook: options[0] ?? idea.title }, hookOptions: options }, { tool: 'propose_variations', summary: 'Three hooks', detail: 'Hook · pick one under the field' });
    return ctx.say(thread, `Here are three hooks, one per pattern, the idea's own pattern first. Pick one under the Hook field, or edit it.${suggestedNote(suggested)}`, [change.id]);
  }

  if (/caption/i.test(text)) {
    const { change, suggested } = writeBrief(ctx.store, ideaId, { fields: { caption: caption(idea, ctx.store.read().settings.strategy) } }, { tool: 'write_brief', summary: 'Caption drafted', detail: 'Caption · from the hook and close' });
    return ctx.say(thread, `I drafted the caption from the hook and the close question. The parts in brackets are yours to fill: I don't know your result.${suggestedNote(suggested)}`, [change.id]);
  }

  if (/main content|story|outline|script|write|brief|draft|points/i.test(text)) {
    const fields = mainContent(idea);
    const keys = (Object.keys(fields) as BriefKey[]).filter((k) => briefFields(idea.format).includes(k));
    const write = Object.fromEntries(keys.map((k) => [k, fields[k] ?? ''])) as Partial<Record<BriefKey, string>>;
    const { change, suggested } = writeBrief(ctx.store, ideaId, { fields: write }, { tool: 'write_brief', summary: 'Main content written', detail: keys.map((k) => BRIEF_LABELS[k]).join(', ') });
    return ctx.say(thread, `I wrote ${keys.map((k) => BRIEF_LABELS[k].toLowerCase()).join(', ')}. The brackets mark what only you know, like your own result.${suggestedNote(suggested)}`, [change.id]);
  }

  await ctx.say(thread, HELP);
}
