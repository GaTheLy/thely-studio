// User writes. They go through the same store but record no AgentChange.
import { outputMoveEffects } from '../../domain/moves';
import type { Format, ID, ISODate, ISODateTime, Output, Piece, PlanSlot, Result, Script, ScriptBlock, Settings, Shot, Stage } from '../../domain/types';
import { PLATFORM_NAMES } from '../../domain/board';
import { mockNow } from './clock';
import { newId, type Store, type Tx } from './store';

const script = (tx: Tx, pieceId: ID): Script => tx.get('scripts', pieceId) ?? { pieceId, version: 1, blocks: [] };
const setBlocks = (tx: Tx, pieceId: ID, fn: (blocks: ScriptBlock[]) => ScriptBlock[]) => {
  const s = script(tx, pieceId);
  tx.put('scripts', pieceId, { ...s, blocks: fn(s.blocks) });
};

export function userWrites(store: Store) {
  const w = (fn: (tx: Tx) => void) => {
    store.write(fn);
  };
  return {
    updatePiece: (id: ID, patch: Partial<Piece>) => w((tx) => tx.update('pieces', id, patch)),
    moveStage: (id: ID, stage: Stage) => w((tx) => tx.update('pieces', id, { stage })),
    updateOutput: (id: ID, patch: Partial<Output>) => w((tx) => tx.update('outputs', id, patch)),

    createPiece({ title, format }: { title: string; format: Format }): ID {
      const id = newId('piece');
      w((tx) => {
        const t = tx.db.settings.templates[format];
        tx.put('pieces', id, { id, title: title.trim() || 'Untitled piece', format, stage: 'queued', scriptStyle: t.scriptStyle, hasShotList: t.shotList, findIds: [], createdBy: 'user' });
        tx.put('scripts', id, { pieceId: id, version: 1, blocks: [] });
        for (const platform of t.platforms) {
          const oid = newId('out');
          tx.put('outputs', oid, { id: oid, pieceId: id, platform, kind: 'main', label: PLATFORM_NAMES[platform], status: 'draft' });
        }
      });
      return id;
    },
    moveOutput: (id: ID, to: ISODateTime | null) =>
      w((tx) => {
        const fx = outputMoveEffects(tx.db, id, to);
        tx.update('outputs', id, fx.outputPatch);
        if (fx.piece && fx.piecePatch) tx.update('pieces', fx.piece.id, fx.piecePatch);
      }),
    moveBlock: (id: ID, date: ISODate, time?: string | null) => w((tx) => tx.update('blocks', id, time === undefined ? { date } : { date, time: time ?? undefined })),

    /** Typing in a block marks it user-edited for good: from then on the agent can only suggest. */
    updateScriptBlock: (pieceId: ID, blockId: ID, patch: Partial<ScriptBlock>) =>
      w((tx) => setBlocks(tx, pieceId, (bs) => bs.map((b) => (b.id === blockId ? { ...b, ...patch, author: 'user', userEdited: true } : b)))),

    insertScriptBlock(pieceId: ID, afterId: ID | null, block: Partial<ScriptBlock> = {}): ID {
      const id = newId('sb');
      w((tx) =>
        setBlocks(tx, pieceId, (bs) => {
          const at = afterId ? bs.findIndex((b) => b.id === afterId) + 1 : 0;
          return [...bs.slice(0, at), { audio: '', ...block, id, author: 'user', userEdited: true }, ...bs.slice(at)];
        }),
      );
      return id;
    },
    deleteScriptBlock: (pieceId: ID, blockId: ID) => w((tx) => setBlocks(tx, pieceId, (bs) => bs.filter((b) => b.id !== blockId))),
    setScriptStyle: (pieceId: ID, style: Piece['scriptStyle']) => w((tx) => tx.update('pieces', pieceId, { scriptStyle: style })),

    resolveSuggestion: (kind: 'script' | 'shot', suggestionId: ID, accept: boolean) =>
      w((tx) => {
        if (kind === 'shot') {
          const shot = Object.values(tx.db.shots).find((s) => s.suggestion?.id === suggestionId);
          if (!shot?.suggestion) throw new Error('That suggestion is already handled.');
          const { field, text } = shot.suggestion;
          const value = accept ? { [field]: text } : {};
          tx.put('shots', shot.id, { ...shot, ...value, suggestion: undefined });
          return;
        }
        const s = Object.values(tx.db.scripts).find((x) => x.blocks.some((b) => b.suggestion?.id === suggestionId));
        if (!s) throw new Error('That suggestion is already handled.');
        setBlocks(tx, s.pieceId, (bs) =>
          bs.map((b) => (b.suggestion?.id === suggestionId ? { ...b, audio: accept ? b.suggestion.text : b.audio, suggestion: undefined } : b)),
        );
      }),

    /** Accept or reject every pending tracked change in a script. */
    reviewChanges: (pieceId: ID, accept: boolean) =>
      w((tx) =>
        setBlocks(tx, pieceId, (bs) =>
          bs.flatMap((b) => {
            if (!b.change) return [b];
            const keep = (b.change.kind === 'insert') === accept;
            return keep ? [{ ...b, change: undefined }] : [];
          }),
        ),
      ),

    upsertShot(shot: Partial<Shot> & { pieceId: ID }): ID {
      const id = shot.id ?? newId('shot');
      w((tx) => {
        const existing = tx.get('shots', id);
        if (existing) return tx.put('shots', id, { ...existing, ...shot, userEdited: true });
        const order = Math.max(0, ...Object.values(tx.db.shots).filter((s) => s.pieceId === shot.pieceId).map((s) => s.order)) + 1;
        tx.put('shots', id, { framing: 'medium', line: '', description: '', location: '', done: false, takes: [], order, ...shot, id, userEdited: true });
      });
      return id;
    },
    reorderShots: (pieceId: ID, ids: ID[]) =>
      w((tx) => ids.filter((id) => tx.get('shots', id)?.pieceId === pieceId).forEach((id, i) => tx.update('shots', id, { order: i + 1 }))),
    keepTake: (shotId: ID, takeId: ID) =>
      w((tx) => {
        const shot = tx.must('shots', shotId);
        tx.put('shots', shotId, { ...shot, done: true, takes: shot.takes.map((t) => ({ ...t, kept: t.id === takeId })) });
      }),

    updatePlanSlot: (planId: ID, slotId: ID, patch: Partial<PlanSlot>) =>
      w((tx) => {
        const plan = tx.must('plans', planId);
        tx.put('plans', planId, { ...plan, slots: plan.slots.map((s) => (s.id === slotId ? { ...s, ...patch } : s)) });
      }),

    /** "Set N reminders": each scheduled output goes to the phone's Today list. */
    setReminders: (pieceId: ID) =>
      w((tx) => {
        for (const o of Object.values(tx.db.outputs)) {
          if (o.pieceId === pieceId && o.scheduledAt && (o.status === 'draft' || o.status === 'ready')) tx.update('outputs', o.id, { status: 'reminder-set' });
        }
        tx.update('pieces', pieceId, { stage: 'scheduled' });
      }),
    /** "I posted it". A post counts as out only now. The piece is published once its main post is out. */
    markPosted: (outputId: ID) =>
      w((tx) => {
        const o = tx.must('outputs', outputId);
        tx.update('outputs', outputId, { status: 'posted', postedAt: mockNow() });
        if (o.kind === 'main') tx.update('pieces', o.pieceId, { stage: 'published' });
      }),
    enterResult: (r: Result) => w((tx) => tx.put('results', r.outputId, r)),
    toggleTask: (id: ID) => w((tx) => tx.update('tasks', id, { done: !tx.must('tasks', id).done })),
    updateSettings: (patch: Partial<Settings>) =>
      w((tx) => {
        tx.db.settings = { ...tx.db.settings, ...patch };
      }),
  };
}
