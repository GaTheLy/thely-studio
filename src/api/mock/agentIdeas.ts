// The scripted agent on Ideas: research, ideas from finds, and talking about a find.
// It only claims what CDE has: topic matches, public counts, numbers the user typed in.
import type { ChatMessage, ID, ISODate } from '../../domain/types';
import { quotedTitle } from './intents';
import { scriptedResearch } from './research';
import type { Store } from './store';
import { researchTopic, suggestIdeas, writeBrief } from './toolsIdeas';

export interface IdeasCtx {
  store: Store;
  today: ISODate;
  say: (thread: string, text: string, changeIds?: ID[], extra?: Partial<ChatMessage>) => Promise<ID>;
  /** Pause between research steps. */
  step: () => Promise<void>;
  stopped: (thread: string) => boolean;
}

/** Research a question. With `ideaId`, the sources and a reading list also go onto that idea's brief. */
export async function research(ctx: IdeasCtx, thread: string, question: string, ideaId?: ID) {
  const { sources, findings } = scriptedResearch(question);
  let progress = { question: question.charAt(0).toUpperCase() + question.slice(1), pagesRead: 0, sources: sources.map((s) => ({ name: s.name, done: false })) };
  ctx.store.emit({ type: 'progress', thread, progress });
  for (const [i, s] of sources.entries()) {
    await ctx.step();
    if (ctx.stopped(thread)) {
      ctx.store.emit({ type: 'progress', thread, progress: null });
      return ctx.say(thread, `Stopped after ${progress.pagesRead} pages. Nothing was saved.`);
    }
    // A fresh object per event: listeners may keep earlier ones.
    progress = { ...progress, pagesRead: progress.pagesRead + s.pages, sources: progress.sources.map((x, j) => (j === i ? { ...x, done: true } : x)) };
    ctx.store.emit({ type: 'progress', thread, progress });
  }
  ctx.store.emit({ type: 'progress', thread, progress: null });
  const title = question.charAt(0).toUpperCase() + question.slice(1);
  const { briefId, change } = researchTopic(ctx.store, title, findings, sources.map((s) => s.name));
  const top = findings[0];
  if (ideaId) {
    const attached = writeBrief(
      ctx.store,
      ideaId,
      {
        sources: sources.map((s) => ({ title: s.name })),
        learnFrom: sources.slice(0, 3).map((s, i) => ({ title: s.name, why: findings[i]?.text ?? 'Background for the main content' })),
      },
      { tool: 'write_brief', summary: 'Research added to the brief', detail: `${sources.length} sources · 3 to read` },
    );
    return ctx.say(
      thread,
      `I read ${progress.pagesRead} pages across ${sources.length} sources. ${top ? `The clearest pattern: ${top.text.charAt(0).toLowerCase()}${top.text.slice(1)}` : ''} I added the sources and a reading list of three to the brief, in the order I'd read them.`,
      [change.id, attached.change.id],
      { attachments: [{ kind: 'brief', id: briefId }] },
    );
  }
  await ctx.say(
    thread,
    `I read ${progress.pagesRead} pages across ${sources.length} sources. ${top ? `The clearest pattern: ${top.text.charAt(0).toLowerCase()}${top.text.slice(1)}` : ''} The brief is in Finds.`,
    [change.id],
    { attachments: [{ kind: 'brief', id: briefId }] },
  );
}

/** "Talk about this" on a find: what CDE knows about it, and nothing more. */
export async function talk(ctx: IdeasCtx, thread: string, text: string) {
  const title = quotedTitle(text);
  const find = title && Object.values(ctx.store.read().finds).find((f) => f.title === title);
  if (!find) return false;
  await ctx.say(thread, `It came from ${find.source}. ${find.why}. I only have the headline and that, so I can't say more yet. Want me to look into it? Say "Research: ${find.title}".`);
  return true;
}


/** "Give me ideas": a list from this morning's finds, each tied to a pillar where one fits. */
export async function ideas(ctx: IdeasCtx, thread: string) {
  const made = suggestIdeas(ctx.store, ctx.today);
  if (!made) return ctx.say(thread, "Every find from this morning is already an idea. New finds arrive tomorrow morning, or ask me to research a question.");
  await ctx.say(
    thread,
    `I made ${made.count} ideas from this morning's finds, in a list called "Ideas from this morning". Each says why now, from the find it came from. The patterns are general advice, not something your numbers have shown yet. Open one to build its brief.`,
    [made.change.id],
  );
}

/** "Left out" notes, one per idea, read badly in a row: keep the first and count the rest. */
export function foldLeftOut(notes: string[]) {
  const left = notes.filter((n) => n.startsWith('Left out'));
  if (left.length <= 1) return notes;
  const rest = notes.filter((n) => !n.startsWith('Left out'));
  return [...rest, `${left[0]} ${left.length - 1} more ${left.length === 2 ? 'idea stays' : 'ideas stay'} in your bank for another week.`];
}
