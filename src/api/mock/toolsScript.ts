// Agent tools for scripts and shot lists. The agent rewrites only lines the user hasn't
// typed in (as tracked changes); on the rest it can only leave a suggestion.
import { count, datePart, fmtDay, timePart } from '../../domain/dates';
import { hookBlock, isHeading, promiseTask, reviewSummary, shotsFromNotes } from '../../domain/script';
import type { AgentChange, ID, Idea, Script, ScriptBlock } from '../../domain/types';
import { starterScript } from './starter';
import { mockNow } from './clock';
import { newId, type Store } from './store';

const must = (c: AgentChange | undefined) => {
  if (!c) throw new Error('Nothing changed. Try again.');
  return c;
};

const readScript = (store: Store, pieceId: ID): Script => {
  const s = store.read().scripts[pieceId];
  if (!s) throw new Error("Couldn't find that script.");
  return s;
};

export interface RewriteResult { draft?: AgentChange; suggest?: AgentChange; rewrote: number; suggested: number; shots: number[] }

/**
 * save_draft on lines the user hasn't touched: the old line is struck, the new one added,
 * both waiting for review in a new version. suggest_edit on lines they have.
 * Shots that cover a rewritten line get a suggestion; shots are never changed.
 */
export function rewriteScript(store: Store, pieceId: ID, rewrite: (text: string) => string | null, what: string): RewriteResult {
  const script = readScript(store, pieceId);
  const review = reviewSummary(script.blocks);
  if (review.pending) throw new Error(`There's already a rewrite waiting for review in v${review.version}. Accept or reject it first.`);
  const next = script.blocks.map((b) => ({ b, text: isHeading(b) ? null : rewrite(b.audio) }));
  const own = next.filter((x) => x.text && !x.b.userEdited);
  const theirs = next.filter((x) => x.text && x.b.userEdited);
  const version = script.version + 1;
  const title = store.read().pieces[pieceId]?.title ?? 'Script';
  const shotsTouched: number[] = [];
  const result: RewriteResult = { rewrote: own.length, suggested: theirs.length, shots: shotsTouched };

  if (own.length) {
    result.draft = must(
      store.write(
        (tx) => {
          const blocks = next.flatMap(({ b, text }): ScriptBlock[] =>
            text && !b.userEdited
              ? [
                  { ...b, change: { kind: 'delete', by: 'agent', version } },
                  { id: newId('sb'), audio: text, visual: b.visual, author: 'agent', userEdited: false, change: { kind: 'insert', by: 'agent', version } },
                ]
              : [b],
          );
          tx.put('scripts', pieceId, { ...script, version, blocks, versions: [...(script.versions ?? []), { version: script.version, at: mockNow(), blocks: script.blocks }] });
          const rewritten = new Map(own.map((x) => [x.b.id, x.text ?? '']));
          for (const shot of Object.values(tx.db.shots).filter((s) => s.pieceId === pieceId).sort((a, b) => a.order - b.order)) {
            const text = shot.scriptBlockId && rewritten.get(shot.scriptBlockId);
            if (!text) continue;
            tx.put('shots', shot.id, { ...shot, suggestion: { id: newId('sg'), field: 'line', text } });
            shotsTouched.push(shot.order);
          }
        },
        { tool: 'save_draft', summary: title, detail: `${what} ${own.length} lines in v${version}`, target: { kind: 'script', id: pieceId } },
      ).change,
    );
  }
  if (theirs.length) result.suggest = suggestEdits(store, pieceId, theirs.map((x) => ({ blockId: x.b.id, text: x.text ?? '' })));
  return result;
}

/** suggest_edit: attaches suggestions. The line itself doesn't change. */
export function suggestEdits(store: Store, pieceId: ID, edits: { blockId: ID; text: string }[]): AgentChange {
  const script = readScript(store, pieceId);
  if (script.blocks.length === 0) {
    throw new Error('This script has no blocks yet. Use create_content to draft the first version.');
  }
  const byId = new Map(edits.map((e) => [e.blockId, e.text]));
  let matched = 0;
  const nextBlocks = script.blocks.map((b) => {
    const text = byId.get(b.id);
    if (!text) return b;
    matched += 1;
    return { ...b, suggestion: { id: newId('sg'), text, by: 'agent' as const } };
  });
  if (matched === 0) {
    throw new Error('None of the provided blockId values match blocks in this script.');
  }
  const title = store.read().pieces[pieceId]?.title ?? 'Script';
  return must(
    store.write(
      (tx) => tx.put('scripts', pieceId, { ...script, blocks: nextBlocks }),
      { tool: 'suggest_edit', summary: title, detail: matched === 1 ? '1 suggestion' : `${matched} suggestions`, target: { kind: 'script', id: pieceId } },
    ).change,
  );
}

/** propose_variations for the hook: stores options on the script (works on empty drafts too). */
export function proposeHooks(store: Store, pieceId: ID, options: string[]): AgentChange {
  const script = readScript(store, pieceId);
  const hook = hookBlock(script.blocks);
  const texts = hook
    ? [hook.audio, ...options.filter((o) => o !== hook.audio)].slice(0, 3)
    : options.filter((o) => o.trim().length > 0).slice(0, 3);
  if (texts.length === 0) throw new Error('Provide at least one hook option.');
  return must(
    store.write(
      (tx) => tx.put('scripts', pieceId, { ...script, hookOptions: texts.map((text, i) => ({ id: newId('hk'), text, selected: Boolean(hook) && i === 0 })) }),
      { tool: 'propose_variations', summary: store.read().pieces[pieceId]?.title ?? 'Script', detail: `${count(hook ? texts.length - 1 : texts.length, 'hook option')}`, target: { kind: 'script', id: pieceId } },
    ).change,
  );
}

/** set_shot_list: one shot per filming note that has no shot yet. Turns the shot list on. */
export function setShotList(store: Store, pieceId: ID): { change?: AgentChange; count: number } {
  const db = store.read();
  const piece = db.pieces[pieceId];
  if (!piece) throw new Error("Couldn't find that piece.");
  const existing = Object.values(db.shots).filter((s) => s.pieceId === pieceId);
  const fresh = shotsFromNotes(db.scripts[pieceId]?.blocks ?? [], existing);
  if (!fresh.length) return { count: 0 };
  let order = Math.max(0, ...existing.map((s) => s.order));
  const { change } = store.write(
    (tx) => {
      for (const s of fresh) {
        const id = newId('shot');
        tx.put('shots', id, { id, pieceId, order: ++order, location: '', done: false, takes: [], userEdited: false, ...s });
      }
      if (!piece.hasShotList) tx.update('pieces', pieceId, { hasShotList: true });
    },
    { tool: 'set_shot_list', summary: piece.title, detail: `${count(fresh.length, 'shot')} from filming notes`, target: { kind: 'piece', id: pieceId } },
  );
  return { change: must(change), count: fresh.length };
}

/** add_task: a line that promises something after posting gets a task at the main post's time. */
export function addPromiseTask(store: Store, pieceId: ID, blockId: ID): AgentChange | undefined {
  const db = store.read();
  const block = db.scripts[pieceId]?.blocks.find((b) => b.id === blockId);
  const title = block && promiseTask(block.audio);
  if (!block || !title) return undefined;
  if (Object.values(db.tasks).some((t) => t.source?.kind === 'script-line' && t.source.blockId === blockId)) return undefined;
  const main = Object.values(db.outputs).filter((o) => o.pieceId === pieceId && o.kind === 'main' && o.scheduledAt).sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))[0];
  const id = newId('task');
  const { change } = store.write(
    (tx) => tx.put('tasks', id, { id, pieceId, outputId: main?.id, title, due: main?.scheduledAt, done: false, source: { kind: 'script-line', blockId } }),
    {
      tool: 'add_task',
      summary: title,
      detail: main?.scheduledAt ? `after posting, ${fmtDay(datePart(main.scheduledAt))} ${timePart(main.scheduledAt)}` : 'after posting',
      target: { kind: 'task', id },
    },
  );
  return must(change);
}

/** save_draft on an empty script: a starter outline for the piece's format, from its idea. */
export function draftStarter(store: Store, pieceId: ID, idea: Idea): AgentChange {
  const piece = store.read().pieces[pieceId];
  if (!piece) throw new Error("Couldn't find that piece.");
  const blocks = starterScript(idea, piece.format, newId);
  return must(
    store.write((tx) => tx.put('scripts', pieceId, { ...(tx.get('scripts', pieceId) ?? { pieceId, version: 1, blocks: [] }), blocks }), {
      tool: 'save_draft', summary: piece.title, detail: `starter script, ${blocks.filter((b) => !b.section).length} lines`, target: { kind: 'script', id: pieceId },
    }).change,
  );
}
