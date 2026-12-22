// The scripted agent on Ideas: research, ideas from finds, talking about a find, and proposing
// pieces (Fill my week, add, make one) that the user edits and approves. Nothing is made until then.
// It only claims what CDE has: topic matches, public counts, numbers the user typed in.
import { count, fmtDay } from '../../domain/dates';
import { aFormat, FORMAT_NAMES } from '../../domain/format';
import { defaultPlatforms, piecesOf, toMake, toPlanIdea } from '../../domain/ideas';
import { checkPlacement, placeAt, placePiece } from '../../domain/placement';
import { planWeek, proposePlan } from '../../domain/planner';
import type { ChatMessage, Db, Format, ID, Idea, ISODate, PlanSlot, ProposalRow, WeekLoad } from '../../domain/types';
import { parseAdd, parseMake, quotedTitle } from './intents';
import { scriptedResearch } from './research';
import { newId, type Store } from './store';
import { makePiecesTool } from './tools';
import { addIdea, researchTopic, suggestIdeas, writeBrief } from './toolsIdeas';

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
      return ctx.say(thread, `Stopped after ${count(progress.pagesRead, 'page')}. Nothing was saved.`);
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
        prep: sources.slice(0, 3).map((s, i) => ({ text: `Read ${s.name}`, note: findings[i]?.text ?? 'Background for the main content' })),
      },
      { tool: 'write_brief', summary: 'Research added to the brief', detail: `${sources.length} sources · 3 to read` },
    );
    return ctx.say(
      thread,
      `I read ${count(progress.pagesRead, 'page')} across ${count(sources.length, 'source')}. ${top ? `The clearest pattern: ${top.text.charAt(0).toLowerCase()}${top.text.slice(1)}` : ''} I added the sources, and three things to read before you make it, in the order I'd read them.`,
      [change.id, attached.change.id],
      { attachments: [{ kind: 'brief', id: briefId }] },
    );
  }
  await ctx.say(
    thread,
    `I read ${count(progress.pagesRead, 'page')} across ${count(sources.length, 'source')}. ${top ? `The clearest pattern: ${top.text.charAt(0).toLowerCase()}${top.text.slice(1)}` : ''} The brief is in Finds.`,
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
    `I made ${count(made.count, 'idea')} from this morning's finds, in a list called "Ideas from this morning". Each says why now, from the find it came from. The patterns are general advice, not something your numbers have shown yet. Open one to build its brief.`,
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

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const posts = (rows: Omit<PlanSlot, 'id'>[]) => rows.reduce((n, r) => n + r.platforms.length + (r.extraOutputs?.length ?? 0), 0);
const row = (db: Db, slot: Omit<PlanSlot, 'id'>, idea: Idea): ProposalRow => ({
  ...slot, id: newId('row'), ideaId: idea.id, ticked: true, madeBefore: piecesOf(db, idea).length, dayOff: db.settings.daysOff.includes(slot.publishDate),
});

/** "Fill my week": every idea with nothing made yet, planned into the week `planWeek` picks. A proposal, not a write. */
export async function fillWeek(ctx: IdeasCtx, thread: string, briefId?: ID) {
  const db = ctx.store.read();
  const bank = toMake(db);
  if (bank.length === 0) return ctx.say(thread, "There are no ideas in your bank to plan yet. Ask me for ideas from this morning's finds, or add your own with New idea.");
  const { weekStart, skipped } = planWeek(db, ctx.today);
  const ideas = bank.map((idea, i) => {
    const format = idea.suggestedFormat ?? 'short';
    const req = toPlanIdea(idea, format, defaultPlatforms(db, format));
    return briefId && i === 0 ? { ...req, findIds: [...req.findIds, briefId] } : req;
  });
  const proposal = proposePlan({ weekStart, ideas }, db, ctx.today);
  const rows = proposal.slots.flatMap((s) => {
    const idea = s.ideaId ? db.ideas[s.ideaId] : undefined;
    return idea ? [row(db, s, idea)] : [];
  });
  const full = skipped
    ? `The week of ${fmtDay(skipped.weekStart, true)} is already full (${skipped.committed} h planned of your ${db.settings.weeklyHours}), so this is for the week of ${fmtDay(weekStart, true)}.`
    : `This is for the week of ${fmtDay(weekStart, true)}.`;
  const notes = foldLeftOut(proposal.notes);
  if (rows.length === 0) return ctx.say(thread, [full, `Nothing fits in the ${proposal.available} h you have left.`, ...notes].join(' '));
  await ctx.say(
    thread,
    [full, `${plural(rows.length, 'piece')} and ${plural(posts(rows), 'post')}, ${proposal.planned} h of the ${proposal.available} h you have left.`, ...notes, `Untick or change anything, then Make ${rows.length}.`].join(' '),
    [],
    { choice: { kind: 'proposal', weekStart, notes: proposal.weekNotes, rows } },
  );
}

/** "The week of Mon 14 Dec would have 27 h of your 17 h with it." */
const weekLine = (w: WeekLoad) => `The week of ${fmtDay(w.weekStart, true)} would have ${w.load} h of your ${w.weekly} h with it.`;

/** One idea as one piece: a one-row proposal, or the overload choices when a week it touches can't hold it or there isn't time. */
async function offer(ctx: IdeasCtx, thread: string, idea: Idea, format: Format, day: ISODate | undefined, said: { lead: string; name: string; changeIds: ID[] }) {
  const db = ctx.store.read();
  const req = toPlanIdea(idea, format, defaultPlatforms(db, format));
  const placement = day ? placeAt(req, day, db, ctx.today) : placePiece(req, db, ctx.today);
  const check = checkPlacement(placement, req, db, ctx.today);
  const { weekStart, ...slot } = placement;
  const when = fmtDay(slot.publishDate, true);
  if (!check.ok) {
    const why = [...(check.noTime ? [check.noTime] : []), ...check.weeks.filter((w) => w.load > w.weekly).map(weekLine)];
    return ctx.say(
      thread,
      [`${said.lead}As ${aFormat(format)} out ${when}, ${said.name} doesn't fit.`, ...why, "So I haven't made it. Pick what you'd like:"].join(' '),
      said.changeIds,
      { choice: { kind: 'overload', ideaId: idea.id, request: req, weeks: check.weeks, options: check.options, madeBefore: piecesOf(db, idea).length } },
    );
  }
  const off = slot.dayOff ? ` ${fmtDay(slot.publishDate)} is a day off.` : '';
  await ctx.say(
    thread,
    [`${said.lead}As ${aFormat(format)}, ${said.name} could go out ${when}.`, ...check.weeks.map(weekLine)].join(' ') + `${off} Change anything, then Make 1.`,
    said.changeIds,
    { choice: { kind: 'proposal', weekStart, notes: [], rows: [row(db, slot, idea)] } },
  );
}

/** "Add a desk tour video on Wednesday": a new idea (with a receipt), then a one-row proposal for it. */
export async function add(ctx: IdeasCtx, thread: string, text: string) {
  const parsed = parseAdd(text, ctx.today);
  if (!parsed) return false;
  const title = parsed.title || `New ${FORMAT_NAMES[parsed.format].toLowerCase()}`;
  const { idea, change } = addIdea(ctx.store, title, parsed.format);
  await offer(ctx, thread, idea, parsed.format, parsed.day, { lead: `I added "${title}" to your ideas. `, name: 'it', changeIds: [change.id] });
  return true;
}

/** 'Make "Eigenvectors, explained" a short for Thursday': a one-row proposal for an idea already in the bank. */
export async function makeOne(ctx: IdeasCtx, thread: string, text: string) {
  const parsed = parseMake(text, ctx.today);
  if (!parsed) return false;
  const asked = parsed.title.toLowerCase();
  const matches = Object.values(ctx.store.read().ideas).filter((i) => i.title.toLowerCase().includes(asked));
  const idea = matches.find((i) => i.title.toLowerCase() === asked) ?? (matches.length === 1 ? matches[0] : undefined);
  if (!idea) await ctx.say(thread, `I can't find one idea called "${parsed.title}". Check its title in Ideas.`);
  else await offer(ctx, thread, idea, parsed.format, parsed.day, { lead: '', name: `"${idea.title}"`, changeIds: [] });
  return true;
}

/** make_pieces for the approved rows: one receipt for all of them. */
function make(ctx: IdeasCtx, rows: (Omit<PlanSlot, 'id'> & { ideaId: ID })[], weekStart: ISODate) {
  const counts = `${plural(rows.length, 'piece')} and ${plural(posts(rows), 'post')}`;
  const { change } = makePiecesTool(ctx.store, rows, { summary: counts, detail: `Week of ${fmtDay(weekStart, true)}` });
  return { change, text: `Made ${counts}.` };
}

/**
 * The user answered a card. A proposal: "make" makes the ticked rows (skipping any whose idea
 * was made or removed meanwhile) or "dismissed"; anything else is refused and the card stays open.
 * An overload: the option picked (unless its idea was made or removed meanwhile), or "dismissed".
 * The card closes only after the make, so a failed one leaves it open.
 */
export async function answer(ctx: IdeasCtx, messageId: ID, optionId: string) {
  const msg = ctx.store.read().messages[messageId];
  const choice = msg?.choice;
  if (!msg || !choice || choice.resolved) throw new Error('That choice is already made.');
  const close = (resolved: 'made' | 'dismissed', made?: number) => ctx.store.write((tx) => tx.put('messages', msg.id, { ...msg, choice: { ...choice, resolved, ...(made === undefined ? {} : { made }) } }));
  if (optionId === 'dismissed') {
    close('dismissed');
    return ctx.say(msg.thread, 'Nothing was made.');
  }
  // The card is a snapshot: an idea made by hand or removed since is left, and said so.
  const db = ctx.store.read();
  const gone = (r: { ideaId: ID; madeBefore: number }) => {
    const idea = db.ideas[r.ideaId];
    return !idea ? 'is no longer in your ideas' : piecesOf(db, idea).length > r.madeBefore ? 'was already made' : undefined;
  };
  if (choice.kind === 'overload') {
    const option = choice.options.find((o) => o.id === optionId);
    if (!option) throw new Error("That option isn't on the card.");
    const why = gone(choice);
    if (why) {
      close('dismissed', 0);
      return ctx.say(msg.thread, `"${choice.request.title}" ${why}, so I left it. Nothing was made.`);
    }
    const { change, text } = make(ctx, [{ ...option.placement, ideaId: choice.ideaId }], option.placement.weekStart);
    ctx.store.write((tx) => tx.put('messages', msg.id, { ...msg, choice: { ...choice, resolved: optionId } }));
    return ctx.say(msg.thread, text, [change.id]);
  }
  if (optionId !== 'make') throw new Error("That option isn't on the card.");
  const ticked = choice.rows.filter((r) => r.ticked);
  if (ticked.length === 0) return ctx.say(msg.thread, 'Tick at least one piece, or choose Not now.');
  const rows = ticked.filter((r) => !gone(r));
  const left = ticked.flatMap((r) => (gone(r) ? [`"${r.title}" ${gone(r)}, so I left it.`] : []));
  if (rows.length === 0) {
    close('dismissed', 0);
    return ctx.say(msg.thread, [...left, 'Nothing was made.'].join(' '));
  }
  const { change, text } = make(ctx, rows, choice.weekStart);
  close('made', rows.length);
  await ctx.say(msg.thread, [text, ...left].join(' '), [change.id]);
}
