import type { Db, ID } from '../../../domain/types';
import { changes, messages, plans } from './changes';
import { finds, topics } from './finds';
import { ideaLists, ideas, ideasForPieces } from './ideas';
import { historyOutputs, historyPieces, results } from './history';
import { blocks, outputs, pieces, tasks } from './pieces';
import { scripts } from './scripts';
import { emptySettings, seedSettings } from './settings';
import { shots } from './shots';

const byId = <T extends { id: ID }>(rows: T[]): Record<ID, T> => Object.fromEntries(rows.map((r) => [r.id, r]));
const by = <T,>(rows: T[], key: (r: T) => ID): Record<ID, T> => Object.fromEntries(rows.map((r) => [key(r), r]));

/** "Mira's studio" on Sat 12 Dec 2026. A fresh copy every call. */
export function seedDb(): Db {
  const allOutputs = [...outputs, ...historyOutputs];
  const board = ideasForPieces([...pieces, ...historyPieces], allOutputs);
  return structuredClone({
    settings: seedSettings,
    pieces: byId(board.pieces),
    outputs: byId(allOutputs),
    blocks: byId(blocks),
    scripts: by(scripts, (s) => s.pieceId),
    shots: byId(shots),
    topics: byId(topics),
    finds: byId(finds),
    plans: byId(plans),
    tasks: byId(tasks),
    results: by(results, (r) => r.outputId),
    messages: byId(messages),
    changes: byId(changes),
    ideas: byId([...ideas, ...board.ideas]),
    ideaLists: byId(ideaLists),
    meta: { version: 7 },
  });
}

/** "Start empty": a new creator with no history. */
export function emptyDb(): Db {
  return structuredClone({
    settings: emptySettings,
    pieces: {}, outputs: {}, blocks: {}, scripts: {}, shots: {}, topics: {}, finds: {},
    plans: {}, tasks: {}, results: {}, messages: {}, changes: {}, ideas: {}, ideaLists: {},
    meta: { version: 7 },
  });
}
