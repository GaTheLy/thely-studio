// What the phone writes: takes from its camera and links from the share sheet. User writes, no receipts.
import { takeName } from '../../domain/phone';
import { linkLabel, toLink } from '../../domain/urls';
import type { ID } from '../../domain/types';
import { mockNow } from './clock';
import { newId, type Store, type Tx } from './store';

export function phoneWrites(store: Store) {
  const w = <R>(fn: (tx: Tx) => R) => store.write(fn).result;
  return {
    /**
     * A take filmed on the phone (simulated): its clip lands in the piece's footage folder, named so
     * Match by name finds the shot, and joins the shot as a take. The first take is the kept one.
     */
    recordTake: (shotId: ID): ID =>
      w((tx) => {
        const shot = tx.must('shots', shotId);
        const piece = tx.must('pieces', shot.pieceId);
        const name = takeName(shot, (piece.footage ?? []).map((f) => f.name));
        // A plausible length that differs a little by shot and take.
        const durationSec = 6 + ((shot.order * 7 + shot.takes.length * 5) % 19);
        const id = newId('take');
        tx.put('pieces', piece.id, { ...piece, footage: [...(piece.footage ?? []), { name, kind: 'video', durationSec, at: mockNow() }] });
        tx.put('shots', shotId, { ...shot, done: true, takes: [...shot.takes, { id, clip: name, durationSec, kept: shot.takes.length === 0 }] });
        return id;
      }),

    /** A link from the share sheet: it lands in Ideas > Finds, with your note. */
    saveFind: ({ url, note }: { url: string; note?: string }): ID =>
      w((tx) => {
        const link = toLink(url);
        if (!link) throw new Error("That isn't a link.");
        const id = newId('find');
        const label = linkLabel(link);
        tx.put('finds', id, { id, kind: 'find', source: new URL(link).hostname.replace(/^www\./, ''), title: note?.trim() || label, url: link, why: 'Saved from your phone', savedAt: mockNow() });
        return id;
      }),
  };
}
