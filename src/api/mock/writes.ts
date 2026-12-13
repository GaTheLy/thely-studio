// User writes. They go through the same store but record no AgentChange.
import { outputMoveEffects } from '../../domain/moves';
import type { Format, ID, ISODate, ISODateTime, Output, OutputField, Piece, Platform, Plan, PlanSlot, Result, Script, ScriptBlock, Settings, Shot, Stage, Topic } from '../../domain/types';
import { canMoveStage, nextStage, STAGE_NAMES } from '../../domain/board';
import { addDays } from '../../domain/dates';
import { reworkSlot } from '../../domain/planner';
import { hookBlock } from '../../domain/script';
import { afterPostingTasks } from '../../domain/publish';
import { cantRemove, newOutput } from '../../domain/outputs';
import { emptyBrief, FORMAT_PLATFORMS } from '../../domain/ideas';
import { startPiece } from './handoff';
import { matchFiles } from '../../domain/footage';
import { applyScriptChoice, shortNameOf, voiceFromAnswers } from '../../domain/workspace';
import type { FirstRunAnswers } from '../types';
import { MOCK_TODAY, mockNow } from './clock';
import { newId, type Store, type Tx } from './store';

/** A hand edit to a plan slot. A new date or format redoes its work days, unless hours were typed too. */
function editSlot(tx: Tx, plan: Plan, slot: PlanSlot, patch: Partial<PlanSlot>): PlanSlot {
  const next = { ...slot, ...patch };
  if (patch.format && !patch.platforms) next.platforms = tx.db.settings.templates[patch.format].platforms;
  if ((patch.format || patch.publishDate) && patch.hoursThisWeek === undefined) Object.assign(next, reworkSlot(next, plan.weekStart, tx.db, MOCK_TODAY));
  return next;
}

const OUTPUT_FIELDS: OutputField[] = ['title', 'subtitle', 'caption', 'description', 'coverText'];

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
    /** Stages flow like a waterfall: forward one step at a time, back to any earlier one. */
    moveStage: (id: ID, stage: Stage) =>
      w((tx) => {
        const piece = tx.must('pieces', id);
        if (!canMoveStage(piece, stage)) {
          const next = nextStage(piece);
          throw new Error(next ? `"${piece.title}" goes to ${STAGE_NAMES[next]} next.` : `"${piece.title}" is already out.`);
        }
        tx.update('pieces', id, { stage });
      }),
    /** Typing in a post's text field makes that field the user's: from then on the agent only suggests. */
    updateOutput: (id: ID, patch: Partial<Output>) =>
      w((tx) => {
        const o = tx.must('outputs', id);
        const typed = OUTPUT_FIELDS.filter((f) => f in patch);
        tx.put('outputs', id, { ...o, ...patch, ...(typed.length ? { userEdited: [...new Set([...(o.userEdited ?? []), ...typed])] } : {}) });
      }),
    resolveOutputSuggestion: (outputId: ID, accept: boolean) =>
      w((tx) => {
        const o = tx.must('outputs', outputId);
        if (!o.suggestion) throw new Error('That suggestion is already handled.');
        tx.put('outputs', outputId, { ...o, ...(accept ? { [o.suggestion.field]: o.suggestion.text } : {}), suggestion: undefined });
      }),
    addTask(pieceId: ID, title: string, due?: ISODateTime): ID {
      const id = newId('task');
      w((tx) => tx.put('tasks', id, { id, pieceId, title, due, done: false, source: { kind: 'user' } }));
      return id;
    },

    /** Adds a post to a piece, named and dated from its main post. `output` can carry everything (Undo puts a removed one back). */
    addOutput(pieceId: ID, output: Partial<Output> & Pick<Output, 'platform' | 'kind'>): ID {
      const id = output.id ?? newId('out');
      w((tx) => {
        const piece = tx.must('pieces', pieceId);
        tx.put('outputs', id, { ...newOutput(tx.db, piece, output.kind, output.platform), ...output, id, pieceId });
      });
      return id;
    },
    removeOutput: (id: ID) =>
      w((tx) => {
        const o = tx.must('outputs', id);
        const why = cantRemove(tx.db, o);
        if (why) throw new Error(why);
        tx.remove('outputs', id);
      }),
    /** The user's own piece: from an idea they pick, or a new idea with this title. Same handoff as an approved plan. */
    createPiece({ title, format, platforms, ideaId, ideaFormatId }: { title: string; format: Format; platforms?: Platform[]; ideaId?: ID; ideaFormatId?: ID }): ID {
      let pieceId = '';
      w((tx) => {
        let id = ideaId && tx.db.ideas[ideaId] ? ideaId : undefined;
        if (!id) {
          id = newId('idea');
          tx.put('ideas', id, { id, title: title.trim() || 'Untitled idea', formats: [], listIds: [], findIds: [], brief: emptyBrief(), createdBy: 'user', createdAt: mockNow() });
        }
        const idea = tx.must('ideas', id);
        const fmt = idea.formats.find((f) => f.id === ideaFormatId);
        const picked = platforms?.length ? platforms : (fmt?.platforms ?? FORMAT_PLATFORMS[format].filter((p) => tx.db.settings.templates[format].platforms.includes(p)));
        pieceId = startPiece(tx, { ideaId: id, ideaFormatId, title: title.trim() || idea.title, format, platforms: picked.length ? picked : FORMAT_PLATFORMS[format].slice(0, 1), findIds: [], createdBy: 'user' });
      });
      return pieceId;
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
      // Typing in a line the agent added accepts it: it's the user's now.
      w((tx) => setBlocks(tx, pieceId, (bs) => bs.map((b) => (b.id === blockId ? { ...b, ...patch, author: 'user', userEdited: true, change: b.change?.kind === 'insert' ? undefined : b.change } : b)))),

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
    /** The whole list at once: deleting several lines, and the Undo that puts them back. */
    replaceScriptBlocks: (pieceId: ID, blocks: ScriptBlock[]) => w((tx) => setBlocks(tx, pieceId, () => blocks)),
    /** Brings back an earlier version as a new one. The current version is kept, so nothing is lost. */
    restoreVersion: (pieceId: ID, version: number) =>
      w((tx) => {
        const s = script(tx, pieceId);
        const old = s.versions?.find((v) => v.version === version);
        if (!old) throw new Error(`v${version} isn't kept any more.`);
        tx.put('scripts', pieceId, {
          ...s,
          version: s.version + 1,
          blocks: old.blocks.map((b) => ({ ...b, change: undefined, suggestion: undefined })),
          versions: [...(s.versions ?? []), { version: s.version, at: mockNow(), blocks: s.blocks }],
        });
      }),
    reorderScriptBlocks: (pieceId: ID, ids: ID[]) =>
      w((tx) =>
        setBlocks(tx, pieceId, (bs) => {
          const byId = new Map(bs.map((b) => [b.id, b]));
          return [...ids.flatMap((i) => byId.get(i) ?? []), ...bs.filter((b) => !ids.includes(b.id))];
        }),
      ),
    /** A comment sits on its first line; `lines` lists every line it covers when several were selected. */
    addComment(pieceId: ID, blockId: ID, text: string, lines?: ID[]): ID {
      const id = newId('cm');
      w((tx) => setBlocks(tx, pieceId, (bs) => bs.map((b) => (b.id === blockId ? { ...b, comments: [...(b.comments ?? []), { id, author: 'user', text, sentToAgent: false, ...(lines && lines.length > 1 ? { lines } : {}) }] } : b))));
      return id;
    },
    removeComment: (pieceId: ID, blockId: ID, commentId: ID) =>
      w((tx) => setBlocks(tx, pieceId, (bs) => bs.map((b) => (b.id === blockId ? { ...b, comments: b.comments?.filter((c) => c.id !== commentId) } : b)))),
    /** Picking a hook option writes it into the hook line, as the user's own text. */
    pickScriptHook: (pieceId: ID, optionId: ID) =>
      w((tx) => {
        const s = script(tx, pieceId);
        const option = s.hookOptions?.find((o) => o.id === optionId);
        const hook = hookBlock(s.blocks);
        if (!option || !hook) throw new Error('That hook option is gone.');
        tx.put('scripts', pieceId, {
          ...s,
          hookOptions: s.hookOptions?.map((o) => ({ ...o, selected: o.id === optionId })),
          blocks: s.blocks.map((b) => (b.id === hook.id ? { ...b, audio: option.text, author: 'user', userEdited: true } : b)),
        });
      }),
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

    /** Accept or reject pending tracked changes: all of them, or only the blocks in `ids` (one line's rewrite). */
    reviewChanges: (pieceId: ID, accept: boolean, ids?: ID[]) =>
      w((tx) =>
        setBlocks(tx, pieceId, (bs) =>
          bs.flatMap((b) => {
            if (!b.change || (ids && !ids.includes(b.id))) return [b];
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
    deleteShot: (id: ID) => w((tx) => tx.remove('shots', id)),
    /** Links a file from the footage folder to a shot, as a take. Nothing is copied. The first take is the kept one. */
    linkClip: (shotId: ID, fileName: string) =>
      w((tx) => {
        const shot = tx.must('shots', shotId);
        const file = tx.db.pieces[shot.pieceId]?.footage?.find((f) => f.name === fileName);
        if (!file) throw new Error(`${fileName} isn't in the footage folder any more.`);
        tx.put('shots', shotId, { ...shot, done: true, takes: [...shot.takes, { id: newId('take'), clip: file.name, durationSec: file.durationSec ?? 0, kept: shot.takes.length === 0 }] });
      }),
    /** Unlinks a take. The file stays in the folder. */
    unlinkTake: (shotId: ID, takeId: ID) =>
      w((tx) => {
        const shot = tx.must('shots', shotId);
        const takes = shot.takes.filter((t) => t.id !== takeId);
        const kept = takes.some((t) => t.kept) ? takes : takes.map((t, i) => ({ ...t, kept: i === 0 }));
        tx.put('shots', shotId, { ...shot, takes: kept, done: kept.length > 0 && shot.done });
      }),
    /** "Match by name" (videos) or "Fill in order" (photos). Returns how many files it linked. */
    matchFiles(pieceId: ID): number {
      let n = 0;
      w((tx) => {
        const piece = tx.must('pieces', pieceId);
        for (const { shotId, file } of matchFiles(tx.db, piece)) {
          const shot = tx.must('shots', shotId);
          tx.put('shots', shotId, { ...shot, done: true, takes: [...shot.takes, { id: newId('take'), clip: file.name, durationSec: file.durationSec ?? 0, kept: shot.takes.length === 0 }] });
          n++;
        }
      });
      return n;
    },
    keepTake: (shotId: ID, takeId: ID) =>
      w((tx) => {
        const shot = tx.must('shots', shotId);
        tx.put('shots', shotId, { ...shot, done: true, takes: shot.takes.map((t) => ({ ...t, kept: t.id === takeId })) });
      }),

    updatePlanSlot: (planId: ID, slotId: ID, patch: Partial<PlanSlot>) =>
      w((tx) => {
        const plan = tx.must('plans', planId);
        tx.put('plans', planId, { ...plan, slots: plan.slots.map((s) => (s.id === slotId ? editSlot(tx, plan, s, patch) : s)) });
      }),
    addPlanSlot(planId: ID, slot: Partial<Omit<PlanSlot, 'id'>> = {}): ID {
      const id = newId('slot');
      w((tx) => {
        const plan = tx.must('plans', planId);
        const format = slot.format ?? 'short';
        const used = new Set(plan.slots.map((s) => s.publishDate));
        const off = new Set(tx.db.settings.daysOff);
        let publishDate = slot.publishDate ?? plan.weekStart;
        for (let i = 0; i < 6 && !slot.publishDate && (used.has(publishDate) || off.has(publishDate) || publishDate <= MOCK_TODAY); i++) publishDate = addDays(publishDate, 1);
        const base: PlanSlot = { id, title: '', format, platforms: tx.db.settings.templates[format].platforms, findIds: [], publishDate, hoursThisWeek: 0, work: [], ...slot };
        tx.put('plans', planId, { ...plan, slots: [...plan.slots, { ...base, ...reworkSlot(base, plan.weekStart, tx.db, MOCK_TODAY) }] });
      });
      return id;
    },
    removePlanSlot: (planId: ID, slotId: ID) =>
      w((tx) => {
        const plan = tx.must('plans', planId);
        tx.put('plans', planId, { ...plan, slots: plan.slots.filter((s) => s.id !== slotId) });
      }),
    reorderPlanSlots: (planId: ID, ids: ID[]) =>
      w((tx) => {
        const plan = tx.must('plans', planId);
        const byId = new Map(plan.slots.map((s) => [s.id, s]));
        tx.put('plans', planId, { ...plan, slots: ids.flatMap((i) => byId.get(i) ?? []) });
      }),

    /** "Set N reminders": each scheduled output goes to the phone's Today list, and the after-posting tasks are added. */
    setReminders: (pieceId: ID) =>
      w((tx) => {
        for (const t of afterPostingTasks(tx.db, pieceId)) {
          const id = newId('task');
          tx.put('tasks', id, { id, ...t });
        }
        for (const o of Object.values(tx.db.outputs)) {
          if (o.pieceId === pieceId && o.scheduledAt && (o.status === 'draft' || o.status === 'ready')) tx.update('outputs', o.id, { status: 'reminder-set' });
        }
        // Reminders don't move a piece backwards; one that's already out stays Published.
        if (tx.must('pieces', pieceId).stage !== 'published') tx.update('pieces', pieceId, { stage: 'scheduled' });
      }),
    /** "I posted it". A post counts as out only now. The piece is published once its main post is out. */
    markPosted: (outputId: ID) =>
      w((tx) => {
        const o = tx.must('outputs', outputId);
        tx.update('outputs', outputId, { status: 'posted', postedAt: mockNow() });
        if (o.kind === 'main') tx.update('pieces', o.pieceId, { stage: 'published' });
      }),
    enterResult: (r: Result) => w((tx) => tx.put('results', r.outputId, { ...r, enteredAt: mockNow() })),
    toggleTask: (id: ID) => w((tx) => tx.update('tasks', id, { done: !tx.must('tasks', id).done })),
    upsertTopic(topic: Partial<Topic> & { name: string }): ID {
      const id = topic.id ?? newId('topic');
      w((tx) => {
        const prev = tx.get('topics', id);
        tx.put('topics', id, { id, sources: [], newToday: 0, ...prev, ...topic, shortName: topic.shortName ?? prev?.shortName ?? shortNameOf(topic.name) });
      });
      return id;
    },
    deleteTopic: (id: ID) => w((tx) => tx.remove('topics', id)),
    /** First run, all at once: template defaults, voice, hours, days off, durations and a first topic. `null` skips it all. */
    finishFirstRun: (a: FirstRunAnswers | null) =>
      w((tx) => {
        const s = tx.db.settings;
        tx.db.settings = a
          ? {
              ...s,
              templates: a.scriptChoice ? applyScriptChoice(s.templates, a.scriptChoice) : s.templates,
              voice: a.voice ? voiceFromAnswers(a.voice.audience, a.voice.words, a.voice.sample) : s.voice,
              weeklyHours: a.weeklyHours,
              daysOff: a.daysOff,
              durations: a.durations,
              firstRunDone: true,
            }
          : { ...s, firstRunDone: true };
        if (a?.topic?.name.trim()) {
          const id = newId('topic');
          tx.put('topics', id, { id, name: a.topic.name.trim(), shortName: shortNameOf(a.topic.name), sources: a.topic.sources, newToday: 0 });
        }
      }),
    updateSettings: (patch: Partial<Settings>) =>
      w((tx) => {
        tx.db.settings = { ...tx.db.settings, ...patch };
      }),
  };
}
