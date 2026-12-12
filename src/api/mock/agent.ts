// The scripted agent. Deterministic. Intents are added milestone by milestone
// (board and calendar in M3, Ideas in M4, pieces in M5); until then it answers honestly.
import { fmtDay } from '../../domain/dates';
import { slips } from '../../domain/slips';
import type { ID, ISODate } from '../../domain/types';
import { mockNow } from './clock';
import { newId, type Store } from './store';

export const FALLBACK_REPLY = "In the demo I can research, plan, rewrite, suggest and reschedule. Try 'Research: …' or 'Plan next week'.";

export function createAgent(store: Store, opts: { think: () => Promise<void>; today: ISODate }) {
  // Chat messages are conversation, not data changes, so they carry no receipt of their own.
  const post = (thread: string, text: string, changeIds: ID[] = []) =>
    store.write((tx) => {
      const id = newId('msg');
      tx.put('messages', id, { id, thread, role: 'agent', text, changeIds, at: mockNow() });
    });

  return {
    async reply(thread: string) {
      store.emit({ type: 'agent', thread, state: 'working' });
      await opts.think();
      post(thread, FALLBACK_REPLY);
      store.emit({ type: 'agent', thread, state: 'idle' });
    },

    /** Once per mock morning: raise slips on the piece's thread and the board. Changes nothing else. */
    morning() {
      const db = store.read();
      if (db.meta.lastMorning === opts.today) return;
      const found = slips(db, opts.today);
      store.write((tx) => {
        for (const slip of found) {
          const title = tx.db.pieces[slip.pieceId]?.title ?? 'A piece';
          const text = `"${slip.title}" is overdue, and it blocks ${fmtDay(slip.blockDate)} for "${title}". I've listed your options. Nothing changes until you pick one.`;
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
