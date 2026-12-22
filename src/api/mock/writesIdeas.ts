// User writes for ideas: adding, editing, Make it, and removing with a way back. No receipts.
import { PLATFORM_NAMES } from '../../domain/board';
import { aFormat } from '../../domain/format';
import { defaultPlatforms, emptyBrief, FORMAT_PLATFORMS, isMade, toPlanIdea } from '../../domain/ideas';
import { hoursByWeek, placeAt } from '../../domain/placement';
import { applyItemOp, applyResearchChange, type ItemOp, type ResearchChange } from '../../domain/items';
import type { Format, ID, Idea, ISODate, Output, Platform, TableName, Tables } from '../../domain/types';
import type { RemovedList, RemovedRows } from '../types';
import { MOCK_TODAY } from './clock';
import { makePieces } from './handoff';
import { newId, type Store, type Tx } from './store';

type Concept = NonNullable<Output['thumbnails']>[number];
const touch = (tx: Tx, id: ID, fn: (idea: Idea) => Idea) => tx.put('ideas', id, fn(tx.must('ideas', id)));

/** Where a row lives in its table: scripts are keyed by pieceId, results by outputId, the rest by id. */
const keyOf = (row: Tables[TableName]): ID => ('id' in row ? row.id : 'outputId' in row ? row.outputId : row.pieceId);

export function ideaWrites(store: Store, today: () => ISODate = () => MOCK_TODAY) {
  const w = <R>(fn: (tx: Tx) => R) => store.write(fn).result;
  return {
    createIdea: ({
      title,
      pillarId,
      notes = '',
      fromFindId,
      findIds = [],
      suggestedFormat,
      fromPhone,
      referenceUrl,
      referenceSource,
      referenceMetric,
    }: {
      title: string;
      pillarId?: ID;
      notes?: string;
      fromFindId?: ID;
      findIds?: ID[];
      suggestedFormat?: Format;
      fromPhone?: boolean;
      referenceUrl?: string;
      referenceSource?: string;
      referenceMetric?: string;
    }): ID =>
      w((tx) => {
        const id = newId('idea');
        const find = fromFindId ? tx.get('finds', fromFindId) : undefined;
        const cleanUrl = referenceUrl && /^https?:\/\//i.test(referenceUrl.trim()) ? referenceUrl.trim() : undefined;
        let refHost = '';
        if (cleanUrl) {
          try {
            refHost = new URL(cleanUrl).hostname.replace(/^www\./, '');
          } catch {
            refHost = '';
          }
        }
        const sourceLabel = referenceSource?.trim() || refHost || undefined;
        const now = store.now();
        const brief = emptyBrief();
        if (cleanUrl) {
          brief.sources.push({
            id: newId('src'),
            title: sourceLabel ?? 'Reference link',
            url: cleanUrl,
            ...(referenceMetric?.trim() ? { note: referenceMetric.trim() } : {}),
          });
        }
        const whyNow = find
          ? { text: find.why, source: find.source, at: find.savedAt, findIds: [find.id] }
          : cleanUrl
            ? {
                text: notes.trim() || 'Inspired by reference post',
                source: [sourceLabel, referenceMetric?.trim()].filter(Boolean).join(' · ') || 'Reference',
                at: now,
                findIds: [],
              }
            : undefined;
        tx.put('ideas', id, {
          id, title: title.trim() || find?.title || 'Untitled idea', notes, suggestedFormat, pillarId, ...(fromPhone ? { fromPhone } : {}),
          whyNow,
          listIds: [], findIds: [...new Set([...(find ? [find.id] : []), ...findIds])],
          brief, createdBy: 'user', createdAt: now,
        });
        return id;
      }),
    updateIdea: (id: ID, patch: Partial<Pick<Idea, 'title' | 'pillarId' | 'patternId' | 'notes' | 'suggestedFormat'>>) => w((tx) => touch(tx, id, (i) => ({ ...i, ...patch }))),

    /** The dates are the user's: each piece's work days go on the open days before its date. */
    makeIt: ({ ideaId, pieces }: { ideaId: ID; pieces: { format: Format; platforms: Platform[]; publishDate: ISODate }[] }): ID[] =>
      w((tx) => {
        if (pieces.length === 0) throw new Error('Pick at least one format to make.');
        if (pieces.some((p) => p.platforms.length === 0)) throw new Error('Pick at least one place for each format to go.');
        for (const p of pieces) {
          const wrong = p.platforms.find((x) => !FORMAT_PLATFORMS[p.format].includes(x));
          const a = aFormat(p.format);
          if (wrong) throw new Error(`${a.charAt(0).toUpperCase()}${a.slice(1)} can't go to ${PLATFORM_NAMES[wrong]}.`);
        }
        const idea = tx.must('ideas', ideaId);
        const rows = pieces.map((p) => placeAt(toPlanIdea(idea, p.format, p.platforms), p.publishDate, tx.db, today()));
        return makePieces(tx, ideaId, rows, 'user');
      }),

    /**
     * The user edits a row of the agent's proposal before approving it. A new date or format redoes
     * the row's work days (flagged `tooSoon` when some had no day left); a new format also resets
     * where it goes. The card works out each week's load again from the rows.
     */
    updateProposalRow: (messageId: ID, rowId: ID, patch: { ticked?: boolean; publishDate?: ISODate; format?: Format }) =>
      w((tx) => {
        const msg = tx.must('messages', messageId);
        const choice = msg.choice;
        if (choice?.kind !== 'proposal' || choice.resolved) throw new Error('That choice is already made.');
        const rows = choice.rows.map((r) => {
          if (r.id !== rowId) return r;
          const format = patch.format ?? r.format;
          const next = { ...r, ticked: patch.ticked ?? r.ticked, format, platforms: format === r.format ? r.platforms : defaultPlatforms(tx.db, format) };
          if (!patch.publishDate && format === r.format) return next;
          const p = placeAt(next, patch.publishDate ?? r.publishDate, tx.db, today());
          return { ...next, publishDate: p.publishDate, work: p.work, dayOff: p.dayOff, tooSoon: p.tooSoon, hoursThisWeek: hoursByWeek(p, tx.db).get(choice.weekStart) ?? 0 };
        });
        tx.put('messages', msg.id, { ...msg, choice: { ...choice, rows } });
      }),

    /** The pieces and everything that points at them. A piece with a post already out stays. */
    removePieces: (ids: ID[]): RemovedRows =>
      w((tx) => {
        const gone = new Set(ids);
        const pieces = ids.map((id) => tx.must('pieces', id));
        const outputs = Object.values(tx.db.outputs).filter((o) => gone.has(o.pieceId));
        for (const p of pieces) {
          if (outputs.some((o) => o.pieceId === p.id && o.status === 'posted')) throw new Error(`A post from "${p.title}" is already out, so the piece stays.`);
        }
        const outIds = new Set(outputs.map((o) => o.id));
        const of = <R extends { pieceId: ID }>(rows: Record<ID, R>) => Object.values(rows).filter((r) => gone.has(r.pieceId));
        const removed = {
          pieces, outputs, scripts: of(tx.db.scripts), blocks: of(tx.db.blocks), tasks: of(tx.db.tasks), shots: of(tx.db.shots),
          results: Object.values(tx.db.results).filter((r) => outIds.has(r.outputId)),
        } satisfies RemovedRows;
        for (const table of Object.keys(removed) as (keyof typeof removed)[]) for (const row of removed[table]) tx.remove(table, keyOf(row));
        return removed;
      }),
    removeIdea: (id: ID): RemovedRows =>
      w((tx) => {
        const idea = tx.must('ideas', id);
        if (isMade(tx.db, idea)) throw new Error('Something is already made from this idea, so it stays.');
        tx.remove('ideas', id);
        return { ideas: [idea] };
      }),
    /** One line of the idea's research added, changed, ticked or removed by hand, applied to the research as it is now. */
    editResearch: (ideaId: ID, change: ResearchChange) => w((tx) => touch(tx, ideaId, (i) => ({ ...i, brief: applyResearchChange(i.brief, change) }))),
    /** One thumbnail concept added, changed or removed by hand, applied to the post's concepts as they are now. */
    editThumbnails: (outputId: ID, op: ItemOp<Concept>) =>
      w((tx) => {
        const o = tx.must('outputs', outputId);
        tx.put('outputs', outputId, { ...o, thumbnails: applyItemOp(o.thumbnails ?? [], op) });
      }),
    setIdeaLists: (ideaId: ID, listIds: ID[]) => w((tx) => touch(tx, ideaId, (i) => ({ ...i, listIds: [...new Set(listIds)].filter((l) => tx.db.ideaLists[l]) }))),
    createList: (name: string): ID =>
      w((tx) => {
        if (!name.trim()) throw new Error('A list needs a name.');
        const id = newId('list');
        tx.put('ideaLists', id, { id, name: name.trim(), createdBy: 'user', createdAt: store.now() });
        return id;
      }),
    /** Removes the list and takes it off its ideas; the ideas themselves stay. `restoreList` puts it back. */
    removeList: (id: ID): RemovedList =>
      w((tx) => {
        const list = tx.must('ideaLists', id);
        const ideas = Object.values(tx.db.ideas).filter((i) => i.listIds.includes(id));
        for (const i of ideas) tx.put('ideas', i.id, { ...i, listIds: i.listIds.filter((l) => l !== id) });
        tx.remove('ideaLists', id);
        return { list, ideaIds: ideas.map((i) => i.id) };
      }),
    /** Undo of removeList: the list comes back onto its ideas as they are now, so edits made since stay. A removed idea stays removed. */
    restoreList: ({ list, ideaIds }: RemovedList) =>
      w((tx) => {
        tx.put('ideaLists', list.id, list);
        for (const id of ideaIds) {
          const idea = tx.get('ideas', id);
          if (idea && !idea.listIds.includes(list.id)) tx.put('ideas', id, { ...idea, listIds: [...idea.listIds, list.id] });
        }
      }),
    restoreRows: (rows: RemovedRows) =>
      w((tx) => {
        for (const table of Object.keys(rows) as TableName[]) for (const row of rows[table] ?? []) tx.put(table, keyOf(row), row);
      }),
  };
}
