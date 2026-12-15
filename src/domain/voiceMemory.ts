import type { Format, ID, ISODateTime, Piece, Script, ScriptBlock, VoiceExample } from './types';

const MIN_WORDS = 5;
const MIN_DIFF_RATIO = 0.15;
const MAX_TEXT_CHARS = 320;
const DEFAULT_MAX_EXAMPLES = 5;
const DEFAULT_MAX_CHARS = 2000;

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function clip(text: string, max = MAX_TEXT_CHARS): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function isSpokenBlock(b: ScriptBlock): boolean {
  return Boolean(b.audio.trim()) && b.change?.kind !== 'delete';
}

/** Word-level Jaccard distance in [0, 1]. Returns 0 for identical word sets, 1 for completely different words. */
export function wordDiffRatio(before: string, after: string): number {
  const a = new Set(normalizeWords(before));
  const b = new Set(normalizeWords(after));
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const w of a) {
    if (b.has(w)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : 1 - intersection / union;
}

/**
 * Deterministically extracts high-signal voice examples from a finished or edited script:
 * - Up to 2 `edit-diff` pairs (`Before (agent) -> After (creator)`) from `userEdited` blocks
 * - 1 finalized `hook` exemplar (opening spoken line)
 * - 1 finalized `cta` exemplar (closing spoken line, if distinct from hook)
 *
 * Zero AI calls, zero vector DB, filters out trivial typo fixes (< 15% word diff or < 5 words).
 */
export function extractVoiceExamples(
  piece: Piece,
  script: Script | undefined,
  pillarId: ID | undefined,
  now: ISODateTime,
): Omit<VoiceExample, 'id'>[] {
  if (!script) return [];
  const spoken = script.blocks.filter(isSpokenBlock);
  if (spoken.length === 0) return [];

  // Map original agent text from the earliest saved version (if any) + per-block `agentOriginal`.
  const v0Map = new Map<ID, string>();
  const earliest = script.versions?.[0]?.blocks ?? [];
  for (const b of earliest) {
    if (b.audio.trim()) v0Map.set(b.id, b.audio.trim());
  }

  const diffCandidates: { score: number; beforeText: string; afterText: string }[] = [];
  for (let i = 0; i < spoken.length; i++) {
    const b = spoken[i];
    if (!b || !b.userEdited) continue;
    const before = (b.agentOriginal ?? v0Map.get(b.id) ?? '').trim();
    const after = b.audio.trim();
    if (!before || !after) continue;
    const beforeWords = normalizeWords(before).length;
    const afterWords = normalizeWords(after).length;
    if (beforeWords < 4 || afterWords < MIN_WORDS) continue;
    const ratio = wordDiffRatio(before, after);
    if (ratio < MIN_DIFF_RATIO) continue;

    let score = ratio;
    if (i === 0) score += 3; // Opening hook rewrite is highest signal
    if (afterWords >= 6 && afterWords <= 55) score += 2; // Crisp 1–3 sentence rewrite
    diffCandidates.push({
      score,
      beforeText: clip(before),
      afterText: clip(after),
    });
  }

  diffCandidates.sort((a, b) => b.score - a.score);
  const topDiffs = diffCandidates.slice(0, 2);

  const out: Omit<VoiceExample, 'id'>[] = topDiffs.map((d) => ({
    pieceId: piece.id,
    pieceTitle: piece.title,
    format: piece.format,
    ...(pillarId ? { pillarId } : {}),
    kind: 'edit-diff' as const,
    beforeText: d.beforeText,
    afterText: d.afterText,
    createdAt: now,
  }));

  const usedAfter = new Set(out.map((e) => e.afterText.toLowerCase()));

  const firstSpoken = spoken[0];
  if (firstSpoken && normalizeWords(firstSpoken.audio).length >= MIN_WORDS) {
    const hookText = clip(firstSpoken.audio);
    if (!usedAfter.has(hookText.toLowerCase())) {
      out.push({
        pieceId: piece.id,
        pieceTitle: piece.title,
        format: piece.format,
        ...(pillarId ? { pillarId } : {}),
        kind: 'hook',
        afterText: hookText,
        createdAt: now,
      });
      usedAfter.add(hookText.toLowerCase());
    }
  }

  const lastSpoken = spoken.length > 1 ? spoken[spoken.length - 1] : undefined;
  if (lastSpoken && normalizeWords(lastSpoken.audio).length >= MIN_WORDS) {
    const ctaText = clip(lastSpoken.audio);
    if (!usedAfter.has(ctaText.toLowerCase())) {
      out.push({
        pieceId: piece.id,
        pieceTitle: piece.title,
        format: piece.format,
        ...(pillarId ? { pillarId } : {}),
        kind: 'cta',
        afterText: ctaText,
        createdAt: now,
      });
    }
  }

  return out;
}

/**
 * Deterministic weighted retrieval of top 3–5 matching voice examples capped at ~2,000 chars (~500 tokens).
 */
export function retrieveVoiceExamples(
  all: VoiceExample[],
  opts: { format: Format; pillarId?: ID; maxExamples?: number; maxChars?: number },
): VoiceExample[] {
  if (all.length === 0) return [];
  const maxExamples = opts.maxExamples ?? DEFAULT_MAX_EXAMPLES;
  const maxChars = opts.maxChars ?? DEFAULT_MAX_CHARS;

  const scored = all.map((ex) => {
    let score = 0;
    if (ex.pinned) score += 4;
    if (ex.format === opts.format) score += 3;
    if (opts.pillarId && ex.pillarId === opts.pillarId) score += 2;
    if (ex.kind === 'edit-diff') score += 1;
    return { ex, score };
  });

  scored.sort((a, b) => b.score - a.score || b.ex.createdAt.localeCompare(a.ex.createdAt));

  const picked: VoiceExample[] = [];
  let chars = 0;
  for (const { ex } of scored) {
    if (picked.length >= maxExamples) break;
    const cost = (ex.beforeText?.length ?? 0) + ex.afterText.length + 40;
    if (picked.length > 0 && chars + cost > maxChars) continue;
    picked.push(ex);
    chars += cost;
  }
  return picked;
}

/** Formats retrieved voice examples into concise contrastive few-shot lines for `buildSystemPrompt`. */
export function formatVoiceMemoryPrompt(examples: VoiceExample[]): string[] {
  if (examples.length === 0) return [];
  const lines = ['Learned voice memory (from the creator’s real script edits — mirror this phrasing and rhythm):'];
  for (const ex of examples) {
    if (ex.kind === 'edit-diff' && ex.beforeText) {
      lines.push(`- [Edit preference] Agent wrote: "${ex.beforeText}" -> Creator rewrote: "${ex.afterText}"`);
    } else if (ex.kind === 'hook') {
      lines.push(`- [Hook example] "${ex.afterText}"`);
    } else {
      lines.push(`- [CTA example] "${ex.afterText}"`);
    }
  }
  lines.push('');
  return lines;
}
