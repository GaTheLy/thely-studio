// The piece thread (`piece:<id>`): tighten or rewrite, hooks, read-only review,
// comments sent from the script, and the shot list. Scripted and deterministic.
import { hookBlock, isHeading, tighten } from '../../domain/script';
import type { ID } from '../../domain/types';
import type { IdeasCtx } from './agentIdeas';
import { addPromiseTask, draftStarter, proposeHooks, rewriteScript, setShotList, suggestEdits } from './toolsScript';
import { draftCaptions, proposeThumbnails } from './toolsPublish';

export const PIECE_HELP = 'In the demo I can write a first draft, tighten the script, give you three hooks, read it without changing anything, make a shot list from your filming notes, draft captions, or suggest thumbnails.';

/** Scripted hook options for the seed pieces; anything else gets two plain variations of its title. */
const HOOKS: Record<string, string[]> = {
  'piece-ai-tutors': ['Only one of the four AI tutors I paid for is still on my laptop.', '62 problems, 4 AI tutors, 1 worth paying for.'],
  'piece-dot-product': ["You already understand the dot product. You just haven't seen it.", 'Two arrows, one shadow, and the formula makes sense.'],
  'piece-three-questions': ['If your folder of unread papers keeps growing, this is for you.', "Three questions. That's my whole system."],
  'piece-backprop': ['Dozens of backprop explanations, and only one survived.', 'Twelve minutes, one neuron, and backprop finally makes sense.'],
};

/** Replies the agent gives to a comment sent from the script, by comment. Numbers come from the script itself. */
const COMMENT_EDITS: Record<string, string> = {
  'cm-nt-1': 'Same problems, same notebook, same hour, for 30 days: 62 problems in all.',
};

const list = (n: number[]) => (n.length < 2 ? `${n[0] ?? ''}` : `${n.slice(0, -1).join(', ')} and ${n.at(-1) ?? ''}`);
const lines = (n: number) => (n === 1 ? '1 line' : `${n} lines`);

export async function replyPiece(ctx: IdeasCtx, thread: string, text: string) {
  const pieceId = thread.slice('piece:'.length);
  const db = ctx.store.read();
  const piece = db.pieces[pieceId];
  const script = db.scripts[pieceId];
  if (!piece) return ctx.say(thread, "I can't find this piece any more. It may have been undone.");
  const hasLines = (script?.blocks ?? []).some((b) => !isHeading(b));

  if (/shot ?list/i.test(text)) {
    const { change, count } = setShotList(ctx.store, pieceId);
    if (!change) return ctx.say(thread, 'There are no filming notes without a shot yet, so I made no shots. Add notes to lines in Doc, or a Visual in Two columns.');
    return ctx.say(thread, `I made ${count} shots from your filming notes. They're in the Shot list.`, [change.id]);
  }
  if (/first draft|draft the script|write the script|write a draft|outline|starter/i.test(text)) {
    if (hasLines) return ctx.say(thread, 'The script already has lines, so I won\'t write over them. Ask me to tighten it, or for three hooks.');
    const idea = piece.ideaId ? db.ideas[piece.ideaId] : undefined;
    if (!idea) return ctx.say(thread, "I can't find this piece's idea, so I have nothing to start from.");
    const change = draftStarter(ctx.store, pieceId, idea);
    return ctx.say(thread, 'I wrote a starter script for this format: a hook from the idea, a section for each part, and a close. The [brackets] are yours to fill; I don\'t know your result.', [change.id]);
  }
  if (/thumbnail/i.test(text)) {
    const change = proposeThumbnails(ctx.store, pieceId);
    if (!change) return ctx.say(thread, 'My thumbnail concepts are already in the Publish kit. You can edit them there, or add your own.');
    return ctx.say(thread, "Thumbnail concepts are in the Publish kit, with why each might work. That's general advice; I have no numbers on your thumbnails.", [change.id]);
  }
  if (/caption/i.test(text)) {
    const r = draftCaptions(ctx.store, pieceId);
    if (!r.change) return ctx.say(thread, 'Every post already has its caption, so nothing changed.');
    const parts = [`I drafted captions for ${r.written} ${r.written === 1 ? 'post' : 'posts'}, different for each platform. They're in the Publish kit; [brackets] are yours to fill.`];
    if (r.suggested) parts.push(`You'd written ${r.suggested === 1 ? 'one' : r.suggested} yourself, so those get a suggestion instead.`);
    return ctx.say(thread, parts.join(' '), [r.change.id]);
  }
  if (!hasLines && piece.format === 'photo') return ctx.say(thread, 'A photo post has no script. I can draft the caption; try "Draft the caption".');
  if (!hasLines) return ctx.say(thread, 'The script is empty, so there is nothing to work on yet. Write a few lines, or ask me again once the plan has started it.');

  if (/don'?t (re)?write|do not (re)?write|just read/i.test(text)) {
    const first = script?.blocks.find((b) => !isHeading(b) && !b.change && tighten(b.audio));
    const edit = first && tighten(first.audio);
    if (!first || !edit) return ctx.say(thread, 'I read it through. Nothing stood out to change, and nothing changed.');
    const change = suggestEdits(ctx.store, pieceId, [{ blockId: first.id, text: edit }]);
    return ctx.say(thread, 'I read it and left one suggestion, under the line it belongs to. Nothing else changed.', [change.id]);
  }

  if (/\bhooks?\b/i.test(text)) {
    const hook = script && hookBlock(script.blocks);
    if (!hook) return ctx.say(thread, 'There is no hook line yet. Write one, and I can offer options for it.');
    const change = proposeHooks(ctx.store, pieceId, HOOKS[pieceId] ?? [`${piece.title}: here is what happened.`, `Before you try this, here is what I learned: ${piece.title.charAt(0).toLowerCase()}${piece.title.slice(1)}.`]);
    return ctx.say(thread, 'Here are two other ways in. They are under the hook line as options; yours stays picked until you choose another.', [change.id]);
  }

  if (/tighten|rewrite|shorter|cut|edit/i.test(text)) {
    const r = rewriteScript(ctx.store, pieceId, tighten, 'Tightened');
    if (!r.rewrote && !r.suggested) return ctx.say(thread, 'I read it through and found nothing to cut. Nothing changed.');
    const parts: string[] = [];
    if (r.rewrote) parts.push(`I tightened ${lines(r.rewrote)} as tracked changes in v${ctx.store.read().scripts[pieceId]?.version ?? ''}. Review them above the script.`);
    if (r.suggested) parts.push(`You wrote ${r.suggested === 1 ? 'one of the lines' : `${r.suggested} of the lines`} yourself, so I left ${r.suggested === 1 ? 'a suggestion' : 'suggestions'} under ${r.suggested === 1 ? 'it' : 'them'} instead.`);
    if (r.shots.length) parts.push(`The rewrite touches ${r.shots.length === 1 ? 'shot' : 'shots'} ${list(r.shots)}, so the shot list has suggestions too.`);
    return ctx.say(thread, parts.join(' '), [r.draft?.id, r.suggest?.id].filter((x): x is ID => !!x));
  }

  return ctx.say(thread, piece.format === 'photo' ? 'For a photo post I can draft the caption. Try "Draft the caption".' : PIECE_HELP);
}

/** A comment sent to the agent from a line. The reply is a suggested edit on that line, or an honest "I can't tell". */
export async function replyComment(ctx: IdeasCtx, pieceId: ID, blockId: ID, commentId: ID) {
  const thread = `piece:${pieceId}`;
  const block = ctx.store.read().scripts[pieceId]?.blocks.find((b) => b.id === blockId);
  const comment = block?.comments?.find((c) => c.id === commentId);
  if (!block || !comment) return ctx.say(thread, "I can't find that comment any more. Nothing changed.");
  const text = COMMENT_EDITS[commentId] ?? (/short|tight|cut|trim/i.test(comment.text) ? tighten(block.audio) : null);
  if (!text) return ctx.say(thread, `I read your note ("${comment.text}") but can't tell what to change from it in the demo. Try "make this shorter". Nothing changed.`);
  const change = suggestEdits(ctx.store, pieceId, [{ blockId, text }]);
  return ctx.say(thread, `For "${comment.text}", I suggested an edit under that line. Accept it or dismiss it there.`, [change.id]);
}

/** After the user saves a line: a promise ("in the pinned comment") becomes an after-posting task. */
export async function watchLine(ctx: IdeasCtx, pieceId: ID, blockId: ID) {
  const change = addPromiseTask(ctx.store, pieceId, blockId);
  if (change) await ctx.say(`piece:${pieceId}`, `That line promises something after posting, so I added a task: "${change.summary}". It is due when the post goes out.`, [change.id]);
}
