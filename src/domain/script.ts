import { isTimecode } from './time';
import type { ID, ScriptBlock, Shot } from './types';

export const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

const toSeconds = (t: string) => {
  const [m, s] = t.split(':').map(Number);
  return (m ?? 0) * 60 + (s ?? 0);
};
const toTimecode = (sec: number) => {
  const s = Math.floor(sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Fills unpinned times from word counts at `wps` words per second. Pinned times
 * stay as typed, and later estimates continue from them. Headings get no time.
 */
export function estimateTimes(blocks: ScriptBlock[], wps: number): ScriptBlock[] {
  let clock = 0;
  return blocks.map((b) => {
    if (b.section && !b.audio.trim()) return b;
    const pinned = b.time?.pinned && isTimecode(b.time.value);
    const start = pinned && b.time ? toSeconds(b.time.value) : clock;
    clock = start + wordCount(b.audio) / wps;
    return pinned ? b : { ...b, time: { value: toTimecode(start), pinned: false } };
  });
}

/** Read-aloud length of a script, as a timecode. */
export const readAloud = (blocks: ScriptBlock[], wps: number) => toTimecode(blocks.reduce((s, b) => s + wordCount(b.audio), 0) / wps);

/** A heading: a block with a section name and no text. */
export const isHeading = (b: ScriptBlock) => !!b.section && !b.audio.trim();

/** The hook line: the first line under a "Hook" heading, else the first line. */
export function hookBlock(blocks: ScriptBlock[]): ScriptBlock | undefined {
  const lines = blocks.filter((b) => !isHeading(b) && b.change?.kind !== 'delete');
  const h = blocks.findIndex((b) => isHeading(b) && /hook/i.test(b.section ?? ''));
  return (h >= 0 ? blocks.slice(h + 1).find((b) => !isHeading(b) && b.change?.kind !== 'delete') : undefined) ?? lines[0];
}

// Words and phrases that pad a spoken line without adding to it.
const FILLER = [
  /,? give or take a few/gi, /\bin total\b/gi, /\boverall\b/gi, /\bhonestly\b/gi, /\bbasically\b/gi, /\bactually\b/gi,
  /\breally\b/gi, /\bpretty\b/gi, /\bvery\b/gi, /\bjust\b/gi, /\bof them\b/gi, /\ba lot\b/gi, /\bthan I expected it to\b/gi,
];
const OPENERS = [/^so,? /i, /^and so,? /i, /^now,? /i, /^okay,? /i, /^before we get into it,? /i];

/**
 * The scripted agent's "tighten": cuts filler words and soft openers. Returns null when
 * there's nothing to cut, so the agent leaves that line alone.
 */
export function tighten(text: string): string | null {
  let t = text;
  for (const re of OPENERS) t = t.replace(re, '');
  for (const re of FILLER) t = t.replace(re, '');
  t = t.replace(/\s{2,}/g, ' ').replace(/\s+([.,?!])/g, '$1').replace(/([.?!]),/g, '$1').replace(/^,\s*/, '').trim();
  // A cut at the start of a sentence leaves it lower case.
  t = t.replace(/(^|[.?!]\s+)([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
  return t && t !== text.trim() ? t : null;
}

/** A line that promises something after posting, which becomes an after-posting task. */
export function promiseTask(text: string): string | null {
  if (/pinned comment/i.test(text)) return 'Pin the comment this line promises';
  if (/link (is )?in the (description|bio)|link below/i.test(text)) return 'Add the link this line promises';
  if (/in the comments/i.test(text)) return 'Reply in the comments as this line promises';
  return null;
}

const FRAMINGS: [RegExp, Shot['framing']][] = [[/close/i, 'close-up'], [/wide/i, 'wide'], [/insert|b-roll|hand|top-down/i, 'insert'], [/screen/i, 'screen'], [/medium/i, 'medium']];
export const framingFromNote = (note: string): Shot['framing'] => FRAMINGS.find(([re]) => re.test(note))?.[1] ?? 'medium';

/**
 * "Make a shot list": one shot per line with a filming note, skipping lines that already
 * have a shot. Screen recordings and B-roll get their own groups.
 */
export function shotsFromNotes(blocks: ScriptBlock[], existing: Pick<Shot, 'scriptBlockId'>[]) {
  const have = new Set(existing.map((s) => s.scriptBlockId));
  return blocks
    .filter((b) => b.visual?.trim() && !isHeading(b) && b.change?.kind !== 'delete' && !have.has(b.id))
    .map((b) => {
      const note = b.visual?.trim() ?? '';
      const framing = framingFromNote(note);
      const group = framing === 'screen' ? 'Screen recordings' : /b-roll/i.test(note) ? 'B-roll' : 'Camera';
      // "Close-up, a printed paper with notes" → the description is what follows the framing.
      const description = note.replace(/^(close-up|close|medium|wide|insert|screen recording|b-roll)\s*,?\s*/i, '') || note;
      return { line: b.audio, scriptBlockId: b.id, framing, group, description: description.charAt(0).toUpperCase() + description.slice(1) };
    });
}

/** The pending agent rewrite: "rewrote 4 lines and cut 2 in v3". */
export function reviewSummary(blocks: ScriptBlock[]) {
  const inserts = blocks.filter((b) => b.change?.kind === 'insert').length;
  const deletes = blocks.filter((b) => b.change?.kind === 'delete').length;
  const version = blocks.find((b) => b.change)?.change?.version;
  return { pending: inserts + deletes > 0, rewrote: inserts, cut: Math.max(0, deletes - inserts), version };
}

/** The script as it was before the pending changes, and as it will be once they're accepted. */
export const beforeChanges = (blocks: ScriptBlock[]) => blocks.filter((b) => b.change?.kind !== 'insert').map((b) => ({ ...b, change: undefined }));
export const afterChanges = (blocks: ScriptBlock[]) => blocks.filter((b) => b.change?.kind !== 'delete').map((b) => ({ ...b, change: undefined }));

export type DiffPart = { kind: 'same' | 'del' | 'ins'; text: string };

/**
 * A word diff, like suggestion mode in a doc: removed words struck, added ones underlined,
 * in one sentence. When the two lines share little, the old one is struck whole, then the new.
 */
export function wordDiff(before: string, after: string): DiffPart[] {
  // Words keep their trailing space, so spaces never match on their own.
  const a = before.match(/\S+\s*/g) ?? [];
  const b = after.match(/\S+\s*/g) ?? [];
  const same = (x?: string, y?: string) => x?.trim() === y?.trim();
  // lcs[i][j]: longest common run of tokens from a[i..] and b[j..].
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  const at = (i: number, j: number) => lcs[i]?.[j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--) {
    const row = lcs[i];
    if (!row) continue;
    for (let j = b.length - 1; j >= 0; j--) row[j] = same(a[i], b[j]) ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  }
  const wordsShared = (() => {
    let n = 0;
    for (let i = 0, j = 0; i < a.length && j < b.length; ) {
      if (same(a[i], b[j])) {
        n++;
        i++;
        j++;
      } else if (at(i + 1, j) >= at(i, j + 1)) i++;
      else j++;
    }
    return n;
  })();
  const longest = Math.max(a.length, b.length, 1);
  if (wordsShared / longest < 0.4) return [{ kind: 'del', text: before }, { kind: 'same', text: ' ' }, { kind: 'ins', text: after }];

  const out: DiffPart[] = [];
  const push = (kind: DiffPart['kind'], text: string) => {
    const last = out.at(-1);
    if (last?.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    // Removed words come before added ones, as in a doc's suggestion mode.
    if (i < a.length && j < b.length && same(a[i], b[j])) {
      push('same', b[j] ?? '');
      i++;
      j++;
    } else if (i < a.length && (j >= b.length || at(i + 1, j) >= at(i, j + 1))) push('del', a[i++] ?? '');
    else push('ins', b[j++] ?? '');
  }
  return out;
}

/** What the script shows: a line, a rewrite (a cut line paired with the line that replaces it), a cut, or an added line. */
export type ScriptRow =
  | { kind: 'line'; id: ID; block: ScriptBlock }
  | { kind: 'rewrite'; id: ID; block: ScriptBlock; was: ScriptBlock }
  | { kind: 'cut'; id: ID; block: ScriptBlock }
  | { kind: 'added'; id: ID; block: ScriptBlock };

export function scriptRows(blocks: ScriptBlock[]): ScriptRow[] {
  const rows: ScriptRow[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (!b) continue;
    const next = blocks[i + 1];
    if (b.change?.kind === 'delete' && next?.change?.kind === 'insert') {
      rows.push({ kind: 'rewrite', id: next.id, block: next, was: b });
      i++;
    } else if (b.change?.kind === 'delete') rows.push({ kind: 'cut', id: b.id, block: b });
    else if (b.change?.kind === 'insert') rows.push({ kind: 'added', id: b.id, block: b });
    else rows.push({ kind: 'line', id: b.id, block: b });
  }
  return rows;
}

/** The block ids a row stands for (a rewrite is two). */
export const rowBlockIds = (r: ScriptRow): ID[] => (r.kind === 'rewrite' ? [r.was.id, r.block.id] : [r.block.id]);
