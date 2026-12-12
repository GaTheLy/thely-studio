import type { DragEvent } from 'react';

/** What's being dragged inside CDE: a piece, an output, a work block, a plan row, or a script or shot row. */
export interface DragItem { kind: 'piece' | 'output' | 'block' | 'slot' | 'row'; id: string }

const TYPE = 'application/x-cde';

export const startDrag = (e: DragEvent, item: DragItem) => {
  e.dataTransfer.setData(TYPE, JSON.stringify(item));
  e.dataTransfer.effectAllowed = 'move';
};

export const readDrag = (e: DragEvent): DragItem | undefined => {
  try {
    const raw = e.dataTransfer.getData(TYPE);
    return raw ? (JSON.parse(raw) as DragItem) : undefined;
  } catch {
    return undefined;
  }
};

export const isCdeDrag = (e: DragEvent) => e.dataTransfer.types.includes(TYPE);
