import type { Db, ID } from '../../../domain/types';
import { changes, messages } from './changes';
import { finds, topics } from './finds';
import { ideaLists, ideas, ideasForPieces } from './ideas';
import { historyOutputs, historyPieces, results } from './history';
import { blocks, outputs, pieces, tasks } from './pieces';
import { scripts } from './scripts';
import { emptySettings, seedSettings } from './settings';
import { shots } from './shots';

const byId = <T extends { id: ID }>(rows: T[]): Record<ID, T> => Object.fromEntries(rows.map((r) => [r.id, r]));
const by = <T,>(rows: T[], key: (r: T) => ID): Record<ID, T> => Object.fromEntries(rows.map((r) => [key(r), r]));

/** "Abelito's studio" on Sat 12 Dec 2026. A fresh copy every call. */
export function seedDb(): Db {
  const allPieces = [...pieces, ...historyPieces];
  return structuredClone({
    settings: seedSettings,
    pieces: byId(allPieces),
    outputs: byId([...outputs, ...historyOutputs]),
    blocks: byId(blocks),
    scripts: by(scripts, (s) => s.pieceId),
    shots: byId(shots),
    topics: byId(topics),
    finds: byId(finds),
    tasks: byId(tasks),
    results: by(results, (r) => r.outputId),
    messages: byId(messages),
    changes: byId(changes),
    ideas: byId([...ideas, ...ideasForPieces(allPieces)]),
    ideaLists: byId(ideaLists),
    voiceExamples: {},
    meta: { version: 10, demoClock: true },
  });
}

/** "Start empty": a new creator with no history. */
export function emptyDb(): Db {
  return structuredClone({
    settings: emptySettings,
    pieces: {}, outputs: {}, blocks: {}, scripts: {}, shots: {}, topics: {}, finds: {},
    tasks: {}, results: {}, messages: {}, changes: {}, ideas: {}, ideaLists: {}, voiceExamples: {},
    meta: { version: 10 },
  });
}
