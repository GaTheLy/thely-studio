// Agent tools for the publish kit and results. Fields the user typed in only get a suggestion.
import { datePart, fmtDay } from '../../domain/dates';
import { linkOrderProblems } from '../../domain/links';
import { draftCaption, simulatedResult, thumbnailIdeas } from '../../domain/publish';
import type { AgentChange, ID, Output, OutputField } from '../../domain/types';
import { mockNow } from './clock';
import { newId, type Store } from './store';

const must = (c: AgentChange | undefined) => {
  if (!c) throw new Error('The tool ran without recording a change.');
  return c;
};

/** Writes a field the user hasn't typed in; on one they have, it leaves a suggestion (one per post). */
function draftField(o: Output, field: OutputField, text: string): Output {
  if (o[field] === text) return o;
  if (o.userEdited?.includes(field)) return o.suggestion ? o : { ...o, suggestion: { id: newId('sg'), field, text } };
  return { ...o, [field]: text };
}

/** save_draft on a piece's posts: captions, titles, cover text and hashtags that differ by platform. */
export function draftCaptions(store: Store, pieceId: ID): { change?: AgentChange; written: number; suggested: number } {
  const db = store.read();
  const piece = db.pieces[pieceId];
  if (!piece) throw new Error("Couldn't find that piece.");
  let written = 0;
  let suggested = 0;
  const { change } = store.write(
    (tx) => {
      for (const o of Object.values(tx.db.outputs).filter((x) => x.pieceId === pieceId && x.status !== 'posted' && x.kind !== 'teaser')) {
        const draft = draftCaption(o, piece, tx.db);
        let next = o;
        for (const field of ['title', 'caption', 'coverText'] as const) {
          const text = draft[field];
          if (text) next = draftField(next, field, text);
        }
        if (draft.hashtags && !o.hashtags?.length) next = { ...next, hashtags: draft.hashtags };
        if (next === o) continue;
        if (next.suggestion !== o.suggestion) suggested++;
        else written++;
        tx.put('outputs', o.id, next);
      }
    },
    { tool: 'save_draft', summary: piece.title, detail: 'captions for each platform', target: { kind: 'piece', id: pieceId } },
  );
  return { change, written, suggested };
}

/** propose_variations: thumbnail concepts on the YouTube post, each with its reason. */
export function proposeThumbnails(store: Store, pieceId: ID): AgentChange {
  const db = store.read();
  const piece = db.pieces[pieceId];
  const yt = Object.values(db.outputs).find((o) => o.pieceId === pieceId && o.platform === 'youtube');
  if (!piece || !yt) throw new Error('This piece has no YouTube post to make thumbnails for.');
  return must(
    store.write((tx) => tx.update('outputs', yt.id, { thumbnails: thumbnailIdeas(piece).map((t) => ({ id: newId('th'), ...t })) }), {
      tool: 'propose_variations',
      summary: piece.title,
      detail: '3 thumbnail concepts',
      target: { kind: 'output', id: yt.id },
    }).change,
  );
}

/**
 * The teaser fix: reword the early post to say when the linked one goes out, and add a
 * task to put the real link in at that time. A caption the user typed only gets a suggestion.
 */
export function fixLinkOrder(store: Store, outputId: ID): AgentChange {
  const db = store.read();
  const problem = linkOrderProblems(Object.values(db.outputs), Object.values(db.tasks)).find((p) => p.outputId === outputId);
  const o = db.outputs[outputId];
  if (!problem || !o) throw new Error('That post no longer goes out before what it links to.');
  const caption = (o.caption ?? '').trim();
  // An existing "out Friday at 19:00" is replaced; otherwise the sentence is added.
  const when = /out \w+day at \d\d:\d\d/i;
  const reworded = when.test(caption) ? caption.replace(when, problem.reword) : `${caption}${caption ? ' ' : ''}The full video is ${problem.reword}.`;
  return must(
    store.write(
      (tx) => {
        tx.put('outputs', outputId, draftField(o, 'caption', reworded));
        const id = newId('task');
        tx.put('tasks', id, { id, pieceId: o.pieceId, outputId, title: problem.task.title, due: problem.task.due, done: false, source: { kind: 'agent' } });
      },
      { tool: 'save_draft', summary: o.label, detail: `says "${problem.reword}", link task ${fmtDay(datePart(problem.task.due))}`, target: { kind: 'output', id: outputId } },
    ).change,
  );
}

/** enter_results: numbers read from a screenshot the user pasted, for posts that have none yet. */
export function readScreenshot(store: Store, pieceId: ID): { change?: AgentChange; count: number } {
  const db = store.read();
  const posted = Object.values(db.outputs).filter((o) => o.pieceId === pieceId && o.status === 'posted' && !db.results[o.id]);
  if (!posted.length) return { count: 0 };
  const { change } = store.write(
    (tx) => posted.forEach((o) => tx.put('results', o.id, { outputId: o.id, enteredAt: mockNow(), ...simulatedResult(o.id, o.platform) })),
    { tool: 'enter_results', summary: db.pieces[pieceId]?.title ?? 'Results', detail: `48-hour numbers for ${posted.length} ${posted.length === 1 ? 'post' : 'posts'}, read from your screenshot`, target: { kind: 'piece', id: pieceId } },
  );
  return { change: must(change), count: posted.length };
}
