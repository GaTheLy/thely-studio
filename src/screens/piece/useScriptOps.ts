import { useEffect, useRef } from 'react';
import type { ID, ScriptBlock } from '../../domain/types';
import { useDeleteScriptBlock, useInsertScriptBlock, useReorderScriptBlocks, useUpdateScriptBlock } from '../../hooks/useDb';

export const lineId = (blockId: ID) => `line-${blockId}`;

/** Editing a script's lines: set, add after (and focus the new line), remove, move. */
export function useScriptOps(pieceId: ID, blocks: ScriptBlock[]) {
  const update = useUpdateScriptBlock();
  const insert = useInsertScriptBlock();
  const remove = useDeleteScriptBlock();
  const reorder = useReorderScriptBlocks();
  // A new line gets focus once it has rendered.
  const focusNext = useRef<ID | null>(null);
  useEffect(() => {
    const id = focusNext.current;
    const el = id ? document.getElementById(lineId(id)) : null;
    if (el) {
      el.focus();
      focusNext.current = null;
    }
  });
  const ids = blocks.map((b) => b.id);
  const moveTo = (id: ID, to: number) => {
    const rest = ids.filter((x) => x !== id);
    rest.splice(Math.max(0, Math.min(to, rest.length)), 0, id);
    reorder.mutate({ pieceId, ids: rest });
  };
  return {
    set: (blockId: ID, patch: Partial<ScriptBlock>) => update.mutate({ pieceId, blockId, patch }),
    addAfter: (afterId: ID | null, block?: Partial<ScriptBlock>) =>
      insert.mutate({ pieceId, afterId, block }, { onSuccess: (id) => (focusNext.current = id) }),
    remove: (blockId: ID) => remove.mutate({ pieceId, blockId }),
    move: (id: ID, delta: -1 | 1) => moveTo(id, ids.indexOf(id) + delta),
    /** A row dropped onto the row at `index`. */
    drop: (id: ID, index: number) => id !== ids[index] && moveTo(id, index),
  };
}

/** What every script view needs to draw and edit its lines. */
export interface LinesProps {
  pieceId: ID;
  script: import('../../domain/types').Script;
  ops: ReturnType<typeof useScriptOps>;
  hookId?: ID;
  tasks: Map<ID, import('../../domain/types').Task>;
  changedTasks: Set<ID>;
  commenting?: ID;
  setCommenting: (id: ID | undefined) => void;
  active?: ID;
  setActive: (id: ID) => void;
}
