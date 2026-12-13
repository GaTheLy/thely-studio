// The scripted agent inside one idea's thread. At the idea stage it researches; the writing
// (hooks, the script, captions) happens on the piece once it's made.
import { FORMAT_NAMES } from '../../domain/format';
import { piecesOf } from '../../domain/ideas';
import { research, type IdeasCtx } from './agentIdeas';

export async function replyIdea(ctx: IdeasCtx, thread: string, text: string) {
  const ideaId = thread.slice('idea:'.length);
  const idea = ctx.store.read().ideas[ideaId];
  if (!idea) return ctx.say(thread, "I can't find this idea any more. It may have been removed.");

  if (/research|look into|dig into|find out/i.test(text)) return research(ctx, thread, idea.title, ideaId);

  if (/hook|caption|script|main content|draft|write|outline/i.test(text)) {
    const made = piecesOf(ctx.store.read(), idea);
    return ctx.say(
      thread,
      made.length
        ? `That's written on the piece: open the ${made.map((p) => FORMAT_NAMES[p.format].toLowerCase()).join(' or ')} on the board and ask me there. Here I can research the idea.`
        : 'Hooks, the script and captions are written on the piece, once you make it with Make it. Then ask me there for a first draft. Here I can research the idea: try "Research this".',
    );
  }

  await ctx.say(thread, 'On an idea I can research it: sources, a reading list and what to get first. Try "Research this".');
}
