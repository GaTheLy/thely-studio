import { STAGE_NAMES } from '../../domain/board';
import type { Piece, Stage } from '../../domain/types';
import { useMoveStage } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';

/** Move a piece to a stage, with a toast that has Undo. The board on the Mac and on the phone both use it. */
export function useMoveWithUndo() {
  const moveStage = useMoveStage();
  const toast = useToast();
  return {
    pending: moveStage.isPending,
    move: (piece: Piece, stage: Stage) => {
      const prev = piece.stage;
      moveStage.mutate({ id: piece.id, stage });
      toast({ text: `"${piece.title}" moved to ${STAGE_NAMES[stage]}.`, undo: () => moveStage.mutate({ id: piece.id, stage: prev }) });
    },
  };
}
