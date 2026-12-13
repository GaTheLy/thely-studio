// The handoff: one format of an idea becomes a piece. Plan approval and Board > New piece both
// come through here. The idea's finds come along and its reading and needs become prep tasks;
// the writing (script, captions) starts here, on the piece.
import { PLATFORM_NAMES } from '../../domain/board';
import { firstToBoard, formatOf, prepTasks } from '../../domain/ideas';
import { starterScript } from './starter';
import { DEFAULT_POST_TIMES } from '../../domain/planner';
import type { Author, Format, ID, IdeaFormat, ISODate, Output, PlanSlot, Platform } from '../../domain/types';
import { mockNow } from './clock';
import { newId, type Tx } from './store';

export interface StartPiece {
  ideaId: ID;
  /** Which format of the idea. A missing one, or a plan row whose format was changed, adds that format to the idea. */
  ideaFormatId?: ID;
  title: string;
  format: Format;
  platforms: Platform[];
  extraOutputs?: PlanSlot['extraOutputs'];
  publishDate?: ISODate;
  planId?: ID;
  findIds: ID[];
  createdBy: Author;
  /** The agent starts the script with an outline for the format (plan approval); otherwise it starts empty. */
  starter?: boolean;
}

export function startPiece(tx: Tx, s: StartPiece): ID {
  const idea = tx.must('ideas', s.ideaId);
  const existing = formatOf(idea, s.ideaFormatId);
  const fmt: IdeaFormat = existing && existing.format === s.format ? existing : { id: newId('fmt'), format: s.format, platforms: s.platforms };
  const pieceId = newId('piece');
  const t = tx.db.settings.templates[s.format];
  const findIds = [...new Set([...s.findIds, ...idea.findIds])];
  const topicId = findIds.map((f) => tx.db.finds[f]?.topicId).find(Boolean);

  tx.put('pieces', pieceId, {
    id: pieceId, title: s.title.trim() || idea.title, format: s.format, stage: 'queued', targetDate: s.publishDate,
    scriptStyle: t.scriptStyle, hasShotList: t.shotList, planId: s.planId, findIds, topicId, createdBy: s.createdBy,
    ideaId: idea.id, ideaFormatId: fmt.id,
  });
  tx.put('scripts', pieceId, { pieceId, version: 1, blocks: s.starter ? starterScript(idea, s.format, newId) : [] });
  const add = (platform: Platform, kind: Output['kind'], label: string) => {
    const id = newId('out');
    tx.put('outputs', id, {
      id, pieceId, platform, kind, label, status: 'draft',
      scheduledAt: s.publishDate ? `${s.publishDate}T${DEFAULT_POST_TIMES[platform]}` : undefined,
    });
  };
  s.platforms.forEach((p) => add(p, 'main', PLATFORM_NAMES[p]));
  s.extraOutputs?.forEach((x) => add(x.platform, x.kind, x.label));
  // Reading and needs belong to the idea: only its first piece gets them, so nothing is done twice.
  if (s.publishDate && firstToBoard(idea)) {
    for (const p of prepTasks(idea, s.publishDate)) {
      const id = newId('task');
      tx.put('tasks', id, { id, pieceId, title: p.title, due: p.due, done: false, source: { kind: 'agent' } });
    }
  }
  const started = { ...fmt, pieceId, startedAt: mockNow() };
  tx.put('ideas', idea.id, { ...idea, formats: existing && existing.id === fmt.id ? idea.formats.map((f) => (f.id === fmt.id ? started : f)) : [...idea.formats, started] });
  return pieceId;
}
