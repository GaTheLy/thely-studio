import { useEffect, useRef, useState } from 'react';
import { rowBlockIds, type ScriptRow } from '../../domain/script';
import type { ID, Script, ScriptBlock, Task } from '../../domain/types';
import { useInsertScriptBlock, useReorderScriptBlocks, useReplaceScriptBlocks, useReviewChanges, useUpdateScriptBlock } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { focusEnd } from '../../ui';

export const lineId = (rowId: ID) => `line-${rowId}`;
export const handleId = (rowId: ID) => `handle-${rowId}`;

/** Editing a script's lines: set, add after (and focus it), delete with Undo, move, review one line. */
export function useScriptOps(pieceId: ID, blocks: ScriptBlock[]) {
  const update = useUpdateScriptBlock();
  const insert = useInsertScriptBlock();
  const replace = useReplaceScriptBlocks();
  const reorder = useReorderScriptBlocks();
  const review = useReviewChanges();
  const toast = useToast();
  // A line to focus once it has rendered (a new line, or the one above a deleted one).
  const focusNext = useRef<{ id: ID; end: boolean } | null>(null);
  useEffect(() => {
    const want = focusNext.current;
    const el = want ? document.getElementById(lineId(want.id)) : null;
    if (!el || !want) return;
    if (want.end) focusEnd(el);
    else el.focus();
    focusNext.current = null;
  });
  const ids = blocks.map((b) => b.id);
  const moveTo = (id: ID, to: number) => {
    const rest = ids.filter((x) => x !== id);
    rest.splice(Math.max(0, Math.min(to, rest.length)), 0, id);
    reorder.mutate({ pieceId, ids: rest });
  };

  /** Deletes rows (a rewrite is two blocks). The toast's Undo puts the whole script back as it was. */
  const removeRows = (rows: ScriptRow[], focusAfter?: ID) => {
    if (!rows.length) return;
    const gone = new Set(rows.flatMap(rowBlockIds));
    const before = blocks;
    replace.mutate({ pieceId, blocks: blocks.filter((b) => !gone.has(b.id)) });
    if (focusAfter) focusNext.current = { id: focusAfter, end: true };
    toast({ text: rows.length === 1 ? 'Line deleted.' : `${rows.length} lines deleted.`, undo: () => replace.mutate({ pieceId, blocks: before }) });
  };

  return {
    set: (blockId: ID, patch: Partial<ScriptBlock>) => update.mutate({ pieceId, blockId, patch }),
    addAfter: (afterId: ID | null, block?: Partial<ScriptBlock>) =>
      insert.mutate({ pieceId, afterId, block }, { onSuccess: (id) => (focusNext.current = { id, end: false }) }),
    removeRows,
    move: (id: ID, delta: -1 | 1) => moveTo(id, ids.indexOf(id) + delta),
    /** A row dropped onto the row at block index `index`. */
    drop: (id: ID, index: number) => id !== ids[index] && moveTo(id, index),
    review: (row: ScriptRow, accept: boolean) => review.mutate({ pieceId, accept, ids: rowBlockIds(row) }),
  };
}

/** Selecting rows: click or Space toggles, Shift extends from the last one picked, Escape clears. */
export function useRowSelection(rows: ScriptRow[]) {
  const [selected, setSelected] = useState<Set<ID>>(new Set());
  const [anchor, setAnchor] = useState<ID>();
  const order = rows.map((r) => r.id);
  const toggle = (id: ID, range: boolean) => {
    if (range && anchor && order.includes(anchor)) {
      const [a, b] = [order.indexOf(anchor), order.indexOf(id)].sort((x, y) => x - y);
      setSelected(new Set(order.slice(a, (b ?? 0) + 1)));
      return;
    }
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
    setAnchor(id);
  };
  /** Shift with an arrow: everything between where selecting started and `to`. */
  const extend = (from: ID, to: ID) => {
    const start = anchor && order.includes(anchor) ? anchor : from;
    const [a, b] = [order.indexOf(start), order.indexOf(to)].sort((x, y) => x - y);
    setSelected(new Set(order.slice(a, (b ?? 0) + 1)));
    setAnchor(start);
  };
  // Rows that no longer exist (deleted, reviewed) drop out of the selection.
  const live = new Set([...selected].filter((id) => order.includes(id)));
  return { selected: live, toggle, extend, clear: () => setSelected(new Set()), rowsSelected: rows.filter((r) => live.has(r.id)) };
}

/** What every script view needs to draw and edit its rows. */
export interface LinesProps {
  pieceId: ID;
  script: Script;
  rows: ScriptRow[];
  ops: ReturnType<typeof useScriptOps>;
  selection: ReturnType<typeof useRowSelection>;
  hookId?: ID;
  tasks: Map<ID, Task>;
  changedTasks: Set<ID>;
  commenting?: { blockId: ID; lines: ID[] };
  setCommenting: (c: { blockId: ID; lines: ID[] } | undefined) => void;
  active?: ID;
  setActive: (id: ID) => void;
  /** Keys on a row's handle: arrows between rows, Shift to extend, Delete, Escape. */
  onHandleKey: (e: React.KeyboardEvent<HTMLButtonElement>, row: ScriptRow) => void;
  /** Line numbers for comments that cover several lines. */
  lineNumber: (blockId: ID) => number;
}
