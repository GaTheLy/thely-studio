import { datePart } from './dates';
import type { Db, ID, ISODateTime, Output, Piece } from './types';

/**
 * What changes when an output moves, wherever it's moved from: the output itself, and
 * the piece's target date when it's the main post that set it. Everything else
 * (board meta, Next 7 days, the publish kit) is derived, so it follows on its own.
 */
export function outputMoveEffects(db: Db, outputId: ID, to: ISODateTime | null) {
  const output = db.outputs[outputId];
  if (!output) throw new Error("Couldn't find that post.");
  const piece = db.pieces[output.pieceId];
  const oldDate = output.scheduledAt ? datePart(output.scheduledAt) : undefined;
  const outputPatch: Partial<Output> = { scheduledAt: to ?? undefined };
  let piecePatch: Partial<Piece> | undefined;
  if (piece && output.kind === 'main' && to && (!piece.targetDate || piece.targetDate === oldDate)) {
    piecePatch = { targetDate: datePart(to) };
  }
  return { output, piece, outputPatch, piecePatch };
}
