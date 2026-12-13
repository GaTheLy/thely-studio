// The handoff: one format of an idea becomes a piece. Plan approval and Board > New piece both
// come through here, so the same things always carry over. It's a one-way copy: after this the
// piece is the working document, and the format's brief stays on the idea as the record.
import { PLATFORM_NAMES } from '../../domain/board';
import { captionFromBrief, emptyFormatBrief, firstToBoard, formatOf, prepTasks, scriptFromBrief } from '../../domain/ideas';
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
}

export function startPiece(tx: Tx, s: StartPiece): ID {
  const idea = tx.must('ideas', s.ideaId);
  const existing = formatOf(idea, s.ideaFormatId);
  const fmt: IdeaFormat = existing && existing.format === s.format ? existing : { id: newId('fmt'), format: s.format, platforms: s.platforms, brief: emptyFormatBrief() };
  const pieceId = newId('piece');
  const t = tx.db.settings.templates[s.format];
  const findIds = [...new Set([...s.findIds, ...idea.findIds])];
  const topicId = findIds.map((f) => tx.db.finds[f]?.topicId).find(Boolean);

  tx.put('pieces', pieceId, {
    id: pieceId, title: s.title.trim() || idea.title, format: s.format, stage: 'queued', targetDate: s.publishDate,
    scriptStyle: t.scriptStyle, hasShotList: t.shotList, planId: s.planId, findIds, topicId, createdBy: s.createdBy,
    ideaId: idea.id, ideaFormatId: fmt.id,
  });
  // The script and the captions start from this format's brief, keeping who wrote what.
  tx.put('scripts', pieceId, { pieceId, version: 1, blocks: scriptFromBrief(fmt, newId) });
  const { caption, userEdited } = captionFromBrief(fmt);
  const add = (platform: Platform, kind: Output['kind'], label: string) => {
    const id = newId('out');
    tx.put('outputs', id, {
      id, pieceId, platform, kind, label, status: 'draft',
      scheduledAt: s.publishDate ? `${s.publishDate}T${DEFAULT_POST_TIMES[platform]}` : undefined,
      ...(kind === 'main' && caption ? { caption, ...(userEdited ? { userEdited: ['caption' as const] } : {}) } : {}),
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
