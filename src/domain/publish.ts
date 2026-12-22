// The publish kit's rules: chapters from script times, the feed preview cut,
// after-posting tasks, and the scripted agent's captions and thumbnail concepts.
import { mainPost } from './board';
import { addDays, datePart, timePart } from './dates';
import { estimateTimes, hookBlock, isHeading } from './script';
import type { Db, ID, ISODateTime, Output, Piece, Platform, ScriptBlock, Task } from './types';

/** YouTube chapters from the script's headings and times: "00:00 Hook". The first is always 00:00. */
export function chapters(blocks: ScriptBlock[], wps: number): string {
  const timed = estimateTimes(blocks.filter((b) => b.change?.kind !== 'delete'), wps);
  const out: string[] = [];
  timed.forEach((b, i) => {
    if (!isHeading(b)) return;
    const next = timed.slice(i + 1).find((x) => !isHeading(x) && x.time);
    if (next?.time) out.push(`${out.length === 0 ? '00:00' : next.time.value} ${b.section ?? ''}`);
  });
  return out.join('\n');
}

/** LinkedIn shows about 210 characters before "…see more". */
export const FEED_CUT = 210;
export function feedPreview(text: string, limit = FEED_CUT) {
  if (text.length <= limit) return { shown: text, more: false };
  const cut = text.slice(0, limit);
  return { shown: cut.slice(0, Math.max(cut.lastIndexOf(' '), limit - 20)).trimEnd(), more: true };
}

/** Medium's "copy as HTML": paragraphs, and a link back to where it first went out. */
export function mediumHtml(title: string, subtitle: string, body: string, original?: string) {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const paras = body.split(/\n{2,}/).filter((p) => p.trim()).map((p) => `<p>${esc(p.trim())}</p>`);
  return [`<h1>${esc(title)}</h1>`, subtitle && `<h2>${esc(subtitle)}</h2>`, ...paras, original && `<p><em>First published on ${esc(original)}.</em></p>`].filter(Boolean).join('\n');
}

/** The after-posting tasks "Set N reminders" adds, unless the piece already has them. */
export function afterPostingTasks(db: Db, pieceId: ID): Omit<Task, 'id'>[] {
  const main = mainPost(db, pieceId);
  if (!main?.scheduledAt) return [];
  const at: ISODateTime = main.scheduledAt;
  const later = `${addDays(datePart(at), 2)}T${timePart(at)}`;
  const want = [
    { title: 'Reply to comments for the first hour', due: at },
    { title: 'Add the 48-hour numbers in Results', due: later },
  ];
  const have = new Set(Object.values(db.tasks).filter((t) => t.pieceId === pieceId).map((t) => t.title));
  return want.filter((t) => !have.has(t.title)).map((t) => ({ ...t, pieceId, outputId: main.id, done: false, source: { kind: 'user' } }));
}

const TAGS: Record<string, string[]> = {
  'topic-academy': ['appledeveloperacademy', 'swift', 'learntocode'],
  'topic-ai': ['ai', 'machinelearning', 'tech'],
  'topic-math': ['math', 'machinelearning', 'linearalgebra'],
  'topic-engineer': ['aiengineer', 'machinelearning', 'techcareer'],
};

/**
 * The scripted agent's caption for a post: the hook, then a line that fits the platform.
 * TikTok is short and asks a question; Reels leans on saving it; Shorts needs a title;
 * LinkedIn gets a few short paragraphs. [Brackets] mark what only the creator knows.
 */
export function draftCaption(output: Output, piece: Piece, db: Db): Partial<Record<'title' | 'caption' | 'coverText', string>> & { hashtags?: string[] } {
  const blocks = db.scripts[piece.id]?.blocks ?? [];
  const hook = hookBlock(blocks)?.audio.trim() || piece.title;
  const tags = (TAGS[piece.topicId ?? ''] ?? ['creator']).map((t) => `#${t}`);
  const lines = blocks.filter((b) => !isHeading(b) && b.change?.kind !== 'delete').map((b) => b.audio.trim()).filter(Boolean);
  const byPlatform: Partial<Record<Platform, () => ReturnType<typeof draftCaption>>> = {
    tiktok: () => ({ caption: `${hook} Would you try it?`, coverText: piece.title.split(' ').slice(0, 4).join(' '), hashtags: tags }),
    reels: () => ({ caption: `${hook}\n\nSave this for tomorrow morning.`, coverText: piece.title.split(' ').slice(0, 4).join(' '), hashtags: tags }),
    shorts: () => ({ title: piece.title.length <= 60 ? piece.title : `${piece.title.slice(0, 57)}…`, caption: hook, hashtags: tags.slice(0, 3) }),
    instagram: () => ({ caption: `${hook}\n\n[One line on what you'd change next.]`, hashtags: tags }),
    linkedin: () => ({ caption: [hook, lines[1] ?? '[What happened, in one or two sentences.]', '[The one thing you would tell someone starting.]', 'What would you add?'].join('\n\n') }),
    youtube: () => ({ title: piece.title }),
    medium: () => ({ title: piece.title }),
  };
  return byPlatform[output.platform]?.() ?? {};
}

/** Thumbnail concepts. The reasons are general advice, labelled so; CDE has no thumbnail numbers. */
export function thumbnailIdeas(piece: Piece): { text: string; why: string }[] {
  const words = piece.title.replace(/[^\w\s]/g, '').split(' ');
  return [
    { text: words.slice(-3).join(' ').toUpperCase(), why: 'General advice: your face plus three words reads at phone size.' },
    { text: 'BEFORE / AFTER', why: 'General advice: a split shows the change before anyone reads a word.' },
    { text: words.find((w) => /^\d+$/.test(w)) ? `${words.find((w) => /^\d+$/.test(w))} ${words[words.length - 1]?.toUpperCase() ?? ''}` : 'ONE YEAR LATER', why: 'General advice: a number or a time span promises a result.' },
  ];
}

/** Numbers "read" from a pasted screenshot, in the demo. Deterministic per post, so tests and reloads agree. */
export function simulatedResult(outputId: ID, platform: Platform) {
  let h = 0;
  for (const c of outputId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const base = { youtube: 2400, tiktok: 5200, reels: 3100, shorts: 2800, instagram: 1400, linkedin: 1900, medium: 600 }[platform];
  const views = Math.round(base * (0.7 + (h % 60) / 100));
  return { views, likes: Math.round(views * 0.06), saves: Math.round(views * (platform === 'reels' ? 0.04 : 0.015)), comments: Math.round(views * 0.006) + (h % 7), follows: Math.round(views * 0.004) };
}
