// The scripted agent on Ideas: research, plans, adding to a plan, and talking about a find.
// It only claims what CDE has: topic matches, public counts, numbers the user typed in.
import { FORMAT_NAMES } from '../../domain/format';
import { checkOverload, planWeek } from '../../domain/planner';
import { fmtDay } from '../../domain/dates';
import type { ChatChoice, ChatMessage, ID, ISODate, PlanIdea } from '../../domain/types';
import { parseAdd, quotedTitle } from './intents';
import { scriptedResearch } from './research';
import type { Store } from './store';
import { proposePlanTool } from './tools';
import { addToPlan, researchTopic, suggestIdeas, writeBrief } from './toolsIdeas';
import { planOrder, toPlanIdea } from '../../domain/ideas';

export interface IdeasCtx {
  store: Store;
  today: ISODate;
  say: (thread: string, text: string, changeIds?: ID[], extra?: Partial<ChatMessage>) => Promise<ID>;
  /** Pause between research steps. */
  step: () => Promise<void>;
  stopped: (thread: string) => boolean;
}

const draftPlan = (store: Store) => Object.values(store.read().plans).filter((p) => p.status === 'draft').pop();
const posts = (slots: { platforms: unknown[]; extraOutputs?: unknown[] }[]) => slots.reduce((n, s) => n + s.platforms.length + (s.extraOutputs?.length ?? 0), 0);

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
    `I read ${progress.pagesRead} pages across ${sources.length} sources. ${top ? `The clearest pattern: ${top.text.charAt(0).toLowerCase()}${top.text.slice(1)}` : ''} The brief is in your inbox.`,
    [change.id],
    { attachments: [{ kind: 'brief', id: briefId }] },
  );
}

export async function plan(ctx: IdeasCtx, thread: string, briefId?: ID) {
  const db = ctx.store.read();
  if (!Object.values(db.finds).some((f) => f.kind === 'find')) {
    return ctx.say(thread, "Your inbox is empty, so I have nothing to plan from yet. Add a research topic in Workspace, and new finds arrive each morning. You can also ask me to research a question with \"Research: …\".");
  }
  // Each format still in the bank is a candidate (re-planning reconsiders the draft's own too); pieces stay out.
  const bank = planOrder(Object.values(db.ideas)).flatMap((i) => i.formats.filter((f) => !f.pieceId).map((f) => toPlanIdea(i, f)));
  if (bank.length === 0) {
    return ctx.say(thread, 'There are no ideas in your bank to plan yet. Ask me for ideas from this morning\'s finds, or add your own with New idea.');
  }
  const { weekStart, skipped } = planWeek(db, ctx.today);
  const ideas: PlanIdea[] = bank.map((idea, i) => (briefId && i === 0 ? { ...idea, findIds: [...idea.findIds, briefId] } : idea));
  const { proposal, change } = proposePlanTool(ctx.store, { weekStart, ideas }, ctx.today);
  const full = skipped
    ? `The week of ${fmtDay(skipped.weekStart, true)} is already full (${skipped.committed} h planned of your ${db.settings.weeklyHours}), so this is for the week of ${fmtDay(weekStart, true)}.`
    : `This is for the week of ${fmtDay(weekStart, true)}.`;
  await ctx.say(
    thread,
    `${full} ${proposal.slots.length} pieces and ${posts(proposal.slots)} posts, ${proposal.planned} h of the ${proposal.available} h you have left. ${foldLeftOut(proposal.notes).join(' ')} Open the plan to edit anything, then approve it when it looks right.`,
    [change.id],
  );
}

/** "Add …" with a draft plan: add it if it fits; if not, change nothing and offer choices. */
export async function add(ctx: IdeasCtx, thread: string, text: string) {
  const parsed = parseAdd(text);
  const draft = draftPlan(ctx.store);
  if (!parsed || !draft) return false;
  const db = ctx.store.read();
  const idea: PlanIdea = { title: parsed.title || `New ${FORMAT_NAMES[parsed.format].toLowerCase()}`, format: parsed.format, platforms: db.settings.templates[parsed.format].platforms, findIds: [] };
  const check = checkOverload(draft, { add: idea }, db, ctx.today);
  if (check.ok) {
    const { added, proposal, change } = addToPlan(ctx.store, draft.id, idea, { today: ctx.today });
    if (added && change) await ctx.say(thread, `Added "${idea.title}" for ${fmtDay(added.publishDate, true)}. It fits: ${proposal.planned} h of ${proposal.available} h.`, [change.id]);
    return true;
  }
  const choice: ChatChoice = { kind: 'overload', planId: draft.id, idea, plannedAfter: check.plannedAfter, available: check.available, options: check.options };
  await ctx.say(
    thread,
    `"${idea.title}" would add ${check.added} h this week. That makes ${check.plannedAfter} h planned of ${check.available} h, ${check.plannedAfter - check.available} h over. I haven't added it. Pick what you'd like:`,
    [],
    { choice },
  );
  return true;
}

export async function choose(ctx: IdeasCtx, messageId: ID, optionId: string) {
  const msg = ctx.store.read().messages[messageId];
  const choice = msg?.choice;
  if (!msg || !choice || choice.resolved) throw new Error('That choice is already made.');
  ctx.store.write((tx) => tx.put('messages', msg.id, { ...msg, choice: { ...choice, resolved: optionId } }));
  if (optionId === 'dismissed') return ctx.say(msg.thread, 'Okay. The plan stays as it is.');

  const db = ctx.store.read();
  const draft = db.plans[choice.planId];
  const last = draft?.slots[draft.slots.length - 1];
  const idea = optionId === 'smaller' ? { ...choice.idea, format: 'short' as const, platforms: db.settings.templates.short.platforms } : choice.idea;
  // Choices were offered because they fit; only "anyway" ignores capacity.
  const { added, proposal, change } = addToPlan(ctx.store, choice.planId, idea, {
    replace: optionId === 'swap' ? last?.id : undefined,
    ignoreCapacity: optionId === 'anyway',
    today: ctx.today,
  });
  if (!added || !change) return ctx.say(msg.thread, `I couldn't fit "${idea.title}" after all. The plan hasn't changed.`);
  const total = `${proposal.planned} h of ${proposal.available} h`;
  const text =
    optionId === 'smaller' ? `Added "${idea.title}" as a short, for ${fmtDay(added.publishDate, true)}. ${total}.`
    : optionId === 'swap' ? `Swapped "${last?.title}" for "${idea.title}". "${last?.title}" is still in your inbox. ${total}.`
    : `Added "${idea.title}" anyway, for ${fmtDay(added.publishDate, true)}. The week is ${proposal.planned - proposal.available} h over: ${total}.`;
  await ctx.say(msg.thread, text, [change.id]);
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
function foldLeftOut(notes: string[]) {
  const left = notes.filter((n) => n.startsWith('Left out'));
  if (left.length <= 1) return notes;
  const rest = notes.filter((n) => !n.startsWith('Left out'));
  return [...rest, `${left[0]} ${left.length - 1} more ${left.length === 2 ? 'idea stays' : 'ideas stay'} in your bank for another week.`];
}
