// The handoff: an idea is made into a piece. The user's Make it and the agent's make_pieces both
// come through here. The idea's finds come along and its reading and needs become prep tasks;
// the writing (script, captions) starts here, on the piece, from an empty script.
import { PLATFORM_NAMES } from '../../domain/board';
import { firstToBoard, prepTasks } from '../../domain/ideas';
import { DEFAULT_POST_TIMES } from '../../domain/planner';
import type { Author, Format, ID, ISODate, Output, PlanSlot, Platform } from '../../domain/types';
import { newId, type Tx } from './store';

export interface StartPiece {
  ideaId: ID;
  /** Defaults to the idea's title. */
  title?: string;
  format: Format;
  platforms: Platform[];
  extraOutputs?: PlanSlot['extraOutputs'];
  publishDate?: ISODate;
  findIds: ID[];
  createdBy: Author;
}

export function startPiece(tx: Tx, s: StartPiece): ID {
  const idea = tx.must('ideas', s.ideaId);
  // Before the piece exists: only the first piece made from the idea gets its prep.
  const first = firstToBoard(tx.db, idea);
  const pieceId = newId('piece');
  const t = tx.db.settings.templates[s.format];
  const findIds = [...new Set([...s.findIds, ...idea.findIds])];
  const topicId = findIds.map((f) => tx.db.finds[f]?.topicId).find(Boolean);

  tx.put('pieces', pieceId, {
    id: pieceId, title: s.title?.trim() || idea.title, format: s.format, stage: 'queued', targetDate: s.publishDate,
    scriptStyle: t.scriptStyle, hasShotList: t.shotList, findIds, topicId, createdBy: s.createdBy, ideaId: idea.id,
  });
  tx.put('scripts', pieceId, { pieceId, version: 1, blocks: [] });
  const add = (platform: Platform, kind: Output['kind'], label: string) => {
    const id = newId('out');
    tx.put('outputs', id, {
      id, pieceId, platform, kind, label, status: 'draft',
      scheduledAt: s.publishDate ? `${s.publishDate}T${DEFAULT_POST_TIMES[platform]}` : undefined,
    });
  };
  s.platforms.forEach((p) => add(p, 'main', PLATFORM_NAMES[p]));
  s.extraOutputs?.forEach((x) => add(x.platform, x.kind, x.label));
  if (s.publishDate && first) {
    for (const p of prepTasks(idea, s.publishDate)) {
      const id = newId('task');
      tx.put('tasks', id, { id, pieceId, title: p.title, due: p.due, done: false, source: { kind: 'agent' } });
    }
  }
  return pieceId;
}

/** One piece per row, each with its work days on the calendar (shoots at 07:00, exports due at 18:00). */
export function makePieces(tx: Tx, ideaId: ID, rows: Omit<PlanSlot, 'id'>[], createdBy: Author): ID[] {
  return rows.map((r) => {
    const pieceId = startPiece(tx, { ideaId, title: r.title, format: r.format, platforms: r.platforms, extraOutputs: r.extraOutputs, publishDate: r.publishDate, findIds: r.findIds, createdBy });
    for (const w of r.work) {
      const id = newId('wb');
      tx.put('blocks', id, { id, pieceId, kind: w.kind, date: w.date, hours: w.hours, time: w.kind === 'shoot' ? '07:00' : w.kind === 'export-due' ? '18:00' : undefined });
    }
    return pieceId;
  });
}
