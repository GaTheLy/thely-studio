// The scripted agent. Deterministic. Intents are added milestone by milestone:
// board and calendar (M3), Ideas (M4, M4b), pieces (M5). Otherwise it answers honestly.
import { fmtDay, datePart, timePart } from '../../domain/dates';
import { linkOrderProblems } from '../../domain/links';
import { slips } from '../../domain/slips';
import type { ChatMessage, ID, ISODate, ISODateTime } from '../../domain/types';
import { add, choose, ideas as suggest, plan, research, talk, type IdeasCtx } from './agentIdeas';
import { replyIdea } from './agentIdea';
import { replyComment, replyPiece, watchLine } from './agentPiece';
import { mockNow } from './clock';
import { isNo, isYes, parseMove } from './intents';
import { newId, type Store } from './store';
import { DayOffError, reschedule } from './tools';

/** An idea's conversation is shared by its formats: `idea:<id>:<format>` talks in `idea:<id>`. */
export const baseThread = (t: string) => (t.startsWith('idea:') ? t.split(':').slice(0, 2).join(':') : t);

export const FALLBACK_REPLY = "In the demo I can research, plan, rewrite, suggest and reschedule. Try 'Research: …' or 'Plan next week'.";

const MOVE_HELP: Record<'piece' | 'date' | 'unscheduled', string> = {
  piece: 'I couldn\'t tell which piece you mean. Try "Move the morning routine to Sat 19".',
  date: 'I couldn\'t read the day. Try "Friday", "Sat 19" or "19 Dec at 10:00".',
  unscheduled: "That post has no date yet. Drag it from the unscheduled tray on the calendar, or tell me the day and I'll set it.",
};

export function createAgent(store: Store, opts: { think: () => Promise<void>; chunk: () => Promise<void>; step: () => Promise<void>; today: ISODate }) {
  /** Waiting for a yes or no before moving onto a day off. One per thread. */
  const pending = new Map<string, { outputId: ID; to: ISODateTime }>();

  /** Threads where the user pressed Stop; the running work checks this between steps. */
  const stopRequests = new Set<string>();

  // Chat messages are conversation, not data changes, so they carry no receipt of their own.
  // Text streams in a few chunks; attachments and choices arrive with the last one.
  async function say(thread: string, text: string, changeIds: ID[] = [], extra: Partial<ChatMessage> = {}) {
    const parts = text.match(/[^.?:]+[.?:]?\s*/g) ?? [text];
    const id = newId('msg');
    let sofar = '';
    for (const [i, part] of parts.entries()) {
      sofar += part;
      const t = sofar.trim();
      const lastPart = i === parts.length - 1;
      store.write((tx) => tx.put('messages', id, { id, thread, role: 'agent', text: t, changeIds, at: mockNow(), ...(lastPart ? extra : {}) }));
      if (!lastPart) await opts.chunk();
    }
    return id;
  }
  const ideas: IdeasCtx = { store, today: opts.today, say, step: opts.step, stopped: (t) => stopRequests.has(t) };

  async function replyIdeas(thread: string, text: string) {
    const research_ = /^\s*research:\s*(.+)$/i.exec(text);
    if (research_?.[1]) return research(ideas, thread, research_[1].trim());
    if (/plan around this/i.test(text)) {
      const brief = Object.values(store.read().finds).filter((f) => f.kind === 'brief').pop();
      return plan(ideas, thread, brief?.id);
    }
    if (await talk(ideas, thread, text)) return;
    if (await add(ideas, thread, text)) return;
    if (/\bplan\b|post next week|what should i post/i.test(text)) return plan(ideas, thread);
    if (/\bideas?\b|banger|suggest/i.test(text)) return suggest(ideas, thread);
    await say(thread, FALLBACK_REPLY);
  }

  async function move(thread: string, outputId: ID, to: ISODateTime, allowDayOff = false) {
    try {
      const change = reschedule(store, { kind: 'output', id: outputId, to }, { allowDayOff });
      const db = store.read();
      const output = db.outputs[outputId];
      const title = output ? db.pieces[output.pieceId]?.title : undefined;
      let text = `Moved "${title}" to ${fmtDay(datePart(to), true)} at ${timePart(to)}.`;
      const problem = linkOrderProblems(Object.values(db.outputs), Object.values(db.tasks)).find((p) => p.targetId === outputId);
      const early = problem && db.outputs[problem.outputId];
      if (problem && early?.scheduledAt) {
        text += ` The ${early.label} still goes out before it, on ${fmtDay(datePart(early.scheduledAt))}. I can reword it to say "${problem.reword}", or move it. I haven't changed it.`;
      }
      await say(thread, text, [change.id]);
    } catch (err) {
      if (!(err instanceof DayOffError)) throw err;
      pending.set(thread, { outputId, to });
      await say(thread, `${err.message.replace('.', '')}, so I haven't moved anything. Move it there anyway?`);
    }
  }

  return {
    /** `target` is the thread, or for an idea `idea:<ideaId>:<formatId>` (the conversation is `idea:<ideaId>`). */
    async reply(target: string, text: string) {
      const thread = baseThread(target);
      store.emit({ type: 'agent', thread, state: 'working' });
      try {
        await opts.think();
        const wait = pending.get(thread);
        if (wait && (isYes(text) || isNo(text))) {
          pending.delete(thread);
          if (isYes(text)) await move(thread, wait.outputId, wait.to, true);
          else await say(thread, 'Okay. Nothing moved.');
          return;
        }
        pending.delete(thread);
        stopRequests.delete(thread);
        if (thread === 'ideas') return await replyIdeas(thread, text);
        if (thread.startsWith('idea:')) return await replyIdea(ideas, target, text);
        if (thread.startsWith('piece:')) return await replyPiece(ideas, thread, text);
        const intent = thread === 'board' ? parseMove(text, store.read(), opts.today) : null;
        if (!intent) return await say(thread, FALLBACK_REPLY);
        if (!intent.ok) return await say(thread, MOVE_HELP[intent.reason]);
        await move(thread, intent.outputId, intent.to);
      } catch (err) {
        await say(thread, `That didn't work: ${err instanceof Error ? err.message : 'something went wrong'}. Nothing changed.`);
      } finally {
        store.emit({ type: 'agent', thread, state: 'idle' });
      }
    },

    /** The user answered a choice in a message. */
    async choose(messageId: ID, optionId: string) {
      const thread = store.read().messages[messageId]?.thread ?? 'ideas';
      store.emit({ type: 'agent', thread, state: 'working' });
      try {
        await opts.think();
        await choose(ideas, messageId, optionId);
      } catch (err) {
        await say(thread, `That didn't work: ${err instanceof Error ? err.message : 'something went wrong'}. Nothing changed.`);
      } finally {
        store.emit({ type: 'agent', thread, state: 'idle' });
      }
    },

    /** A comment sent from a script line. Shown in the piece's thread as the user's message, then the reply. */
    async comment(pieceId: ID, blockId: ID, commentId: ID) {
      const thread = `piece:${pieceId}`;
      store.emit({ type: 'agent', thread, state: 'working' });
      try {
        await opts.think();
        await replyComment(ideas, pieceId, blockId, commentId);
      } catch (err) {
        await say(thread, `That didn't work: ${err instanceof Error ? err.message : 'something went wrong'}. Nothing changed.`);
      } finally {
        store.emit({ type: 'agent', thread, state: 'idle' });
      }
    },

    /** The user saved a script line; the agent looks for promises that need an after-posting task. */
    async lineChanged(pieceId: ID, blockId: ID) {
      await watchLine(ideas, pieceId, blockId);
    },

    stop(thread: string) {
      stopRequests.add(thread);
    },

    /** Once per mock morning: raise slips on the piece's thread and the board. Changes nothing else. */
    morning() {
      const db = store.read();
      if (db.meta.lastMorning === opts.today) return;
      const found = slips(db, opts.today);
      store.write((tx) => {
        for (const slip of found) {
          const title = tx.db.pieces[slip.pieceId]?.title ?? 'A piece';
          const text = `"${slip.title}" is overdue, and it blocks ${fmtDay(slip.blockDate)} for "${title}". I've listed your options on its Edit tab. Nothing changes until you pick one.`;
          for (const thread of [`piece:${slip.pieceId}`, 'board']) {
            const id = newId('msg');
            tx.put('messages', id, { id, thread, role: 'agent', text, changeIds: [], at: mockNow() });
          }
        }
        tx.db.meta = { ...tx.db.meta, lastMorning: opts.today };
      });
    },
  };
}
