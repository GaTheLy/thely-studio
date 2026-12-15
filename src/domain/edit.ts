// The Edit tab's rules: the B-roll list, the default checklist, and what "Send to your editor" makes.
import { estimateTimes } from './script';
import type { Db, ExportSlot, ID, Piece } from './types';

export interface BrollRow {
  shotId: ID;
  n: number;
  description: string;
  at?: string;
  clip?: string;
  take?: string;
  durationSec?: number;
  fps?: number;
  done: boolean;
}

/** Formats seconds as `m:ss` (e.g. `0:14`, `4:35`). */
export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Total rough-cut duration across all B-roll rows that have a linked clip duration. */
export function roughCutSec(rows: BrollRow[]): number {
  return rows.reduce((sum, r) => sum + (r.durationSec ?? 0), 0);
}

/** Shots in a B-roll group, else every shot: with where it goes (its line's time) and the kept take. */
export function brollRows(db: Db, pieceId: ID): BrollRow[] {
  const piece = db.pieces[pieceId];
  const byName = new Map((piece?.footage ?? []).map((f) => [f.name, f]));
  const shots = Object.values(db.shots).filter((s) => s.pieceId === pieceId).sort((a, b) => a.order - b.order);
  const broll = shots.filter((s) => /b-roll/i.test(s.group ?? ''));
  const times = new Map(estimateTimes(db.scripts[pieceId]?.blocks ?? [], db.settings.readingWordsPerSecond).map((b) => [b.id, b.time?.value]));
  return (broll.length ? broll : shots).map((s) => {
    const kept = s.takes.findIndex((t) => t.kept);
    const keptTake = kept >= 0 ? s.takes[kept] : undefined;
    const file = keptTake ? byName.get(keptTake.clip) : undefined;
    const durationSec = file?.durationSec ?? (keptTake && keptTake.durationSec > 0 ? keptTake.durationSec : undefined);
    return {
      shotId: s.id,
      n: shots.indexOf(s) + 1,
      description: s.description,
      at: s.scriptBlockId ? times.get(s.scriptBlockId) : undefined,
      clip: keptTake?.clip,
      take: kept >= 0 ? `take ${kept + 1} of ${s.takes.length}` : undefined,
      durationSec,
      fps: file?.fps,
      done: s.done,
    };
  });
}

/** The export slots a piece needs: the latest cut, a 16:9 master for YouTube, a 9:16 cut for vertical posts. */
export function exportSlots(db: Db, pieceId: ID): { slot: ExportSlot; label: string }[] {
  const outputs = Object.values(db.outputs).filter((o) => o.pieceId === pieceId);
  const slots: { slot: ExportSlot; label: string }[] = [{ slot: 'cut', label: 'Latest cut' }];
  if (outputs.some((o) => o.platform === 'youtube')) slots.push({ slot: 'master', label: '16:9 master' });
  if (outputs.some((o) => ['tiktok', 'reels', 'shorts'].includes(o.platform))) slots.push({ slot: 'vertical', label: '9:16 cut' });
  return slots;
}

const csv = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/**
 * The hand-off: the B-roll list as a CSV, so whoever edits finds each shot, where it goes and
 * which take to use. Timelines for CapCut, Premiere, Final Cut and Resolve need CDE to read the
 * footage, which comes later.
 */
export function brollCsv(piece: Piece, rows: BrollRow[]): { filename: string; mime: string; content: string } {
  const base = piece.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const lines = ['#,Shot,Where it goes,Clip,Take', ...rows.map((r) => [String(r.n).padStart(2, '0'), r.description, r.at ?? '', r.clip ?? 'Not shot yet', r.take ?? ''].map(csv).join(','))];
  return { filename: `${base}-broll.csv`, mime: 'text/csv', content: lines.join('\n') };
}
