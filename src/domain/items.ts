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

/** A sequel angle has no id of its own: its text is its id. */
export interface Sequel { id: string; text: string }

/** One change to one of an idea's research lists. */
export type ResearchChange =
  | { list: 'learnFrom'; op: ItemOp<IdeaBrief['learnFrom'][number]> }
  | { list: 'needs'; op: ItemOp<IdeaBrief['needs'][number]> }
  | { list: 'sources'; op: ItemOp<IdeaBrief['sources'][number]> }
  | { list: 'sequels'; op: ItemOp<Sequel> };

export function applyResearchChange(brief: IdeaBrief, c: ResearchChange): IdeaBrief {
  switch (c.list) {
    case 'learnFrom':
      return { ...brief, learnFrom: applyItemOp(brief.learnFrom, c.op) };
    case 'needs':
      return { ...brief, needs: applyItemOp(brief.needs, c.op) };
    case 'sources':
      return { ...brief, sources: applyItemOp(brief.sources, c.op) };
    case 'sequels':
      return { ...brief, sequels: applyItemOp(brief.sequels.map((text) => ({ id: text, text })), c.op).map((s) => s.text) };
  }
}
