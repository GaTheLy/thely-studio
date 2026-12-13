// One change to a list of items, applied to whatever the list is now. Sending changes instead of
// whole lists means two quick edits (or an Undo after another edit) never overwrite each other.
import type { IdeaBrief } from './types';

export type ItemOp<T> =
  | { kind: 'add'; item: T; /** Where to put it back (Undo of a removal); the end otherwise. */ at?: number }
  | { kind: 'edit'; id: string; patch: Partial<T> }
  | { kind: 'remove'; id: string };

export function applyItemOp<T extends { id: string }>(items: T[], op: ItemOp<T>): T[] {
  switch (op.kind) {
    case 'add': {
      if (items.some((x) => x.id === op.item.id)) return items;
      const at = Math.min(op.at ?? items.length, items.length);
      return [...items.slice(0, at), op.item, ...items.slice(at)];
    }
    case 'edit':
      return items.map((x) => (x.id === op.id ? { ...x, ...op.patch } : x));
    case 'remove':
      return items.filter((x) => x.id !== op.id);
  }
}

/** One change to one of an idea's research lists. */
export type ResearchChange =
  | { list: 'prep'; op: ItemOp<IdeaBrief['prep'][number]> }
  | { list: 'sources'; op: ItemOp<IdeaBrief['sources'][number]> };

export function applyResearchChange(brief: IdeaBrief, c: ResearchChange): IdeaBrief {
  switch (c.list) {
    case 'prep':
      return { ...brief, prep: applyItemOp(brief.prep, c.op) };
    case 'sources':
      return { ...brief, sources: applyItemOp(brief.sources, c.op) };
  }
}
