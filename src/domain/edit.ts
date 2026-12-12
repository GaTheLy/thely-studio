// The Edit tab's rules: the B-roll list, the default checklist, and what "Send to your editor" makes.
import { estimateTimes } from './script';
import type { Db, ExportSlot, ID, Piece, Settings } from './types';

export interface BrollRow { shotId: ID; n: number; description: string; at?: string; clip?: string; take?: string; done: boolean }

/** Shots in a B-roll group, else every shot: with where it goes (its line's time) and the kept take. */
export function brollRows(db: Db, pieceId: ID): BrollRow[] {
  const shots = Object.values(db.shots).filter((s) => s.pieceId === pieceId).sort((a, b) => a.order - b.order);
  const broll = shots.filter((s) => /b-roll/i.test(s.group ?? ''));
  const times = new Map(estimateTimes(db.scripts[pieceId]?.blocks ?? [], db.settings.readingWordsPerSecond).map((b) => [b.id, b.time?.value]));
  return (broll.length ? broll : shots).map((s) => {
    const kept = s.takes.findIndex((t) => t.kept);
    return {
      shotId: s.id,
      n: shots.indexOf(s) + 1,
      description: s.description,
      at: s.scriptBlockId ? times.get(s.scriptBlockId) : undefined,
      clip: s.takes[kept]?.clip,
      take: kept >= 0 ? `take ${kept + 1} of ${s.takes.length}` : undefined,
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

/** The checklist a piece starts with. Missing shots and each export get their own line. */
export function defaultChecklist(db: Db, piece: Piece): { id: ID; text: string; done: boolean }[] {
  const missing = Object.values(db.shots).filter((s) => s.pieceId === piece.id && !s.done).length;
  const items = [
    'Rough cut',
    'B-roll in place',
    ...(missing ? [`Film the ${missing} missing ${missing === 1 ? 'shot' : 'shots'}`] : []),
    'Captions',
    'Sound',
    'Colour',
    ...exportSlots(db, piece.id).filter((s) => s.slot !== 'cut').map((s) => `Export the ${s.label}`),
  ];
  return items.map((text, i) => ({ id: `ck-${i + 1}`, text, done: false }));
}

export const EDITORS: { id: Settings['editorExport']; title: string; consequence: string }[] = [
  { id: 'capcut', title: 'CapCut', consequence: 'Clips renamed in script order, plus the B-roll list.' },
  { id: 'premiere', title: 'Premiere Pro', consequence: 'An XML sequence with the clips in script order.' },
  { id: 'fcp', title: 'Final Cut Pro', consequence: 'An FCPXML project with the clips in script order.' },
  { id: 'resolve', title: 'DaVinci Resolve', consequence: 'An EDL with the clips in script order.' },
  { id: 'list', title: 'Any editor', consequence: 'The B-roll list as a CSV you can open anywhere.' },
];

const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const csv = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/**
 * What "Send to your editor" makes. Phase 1 has no media, so the XML formats are
 * placeholders that list the clips; the CSV and the CapCut rename list are real.
 */
export function editorFile(kind: Settings['editorExport'], piece: Piece, rows: BrollRow[]): { filename: string; mime: string; content: string } {
  const base = slug(piece.title);
  const kept = rows.filter((r) => r.clip);
  const list = ['#,Shot,Where it goes,Clip,Take', ...rows.map((r) => [String(r.n).padStart(2, '0'), r.description, r.at ?? '', r.clip ?? 'Not shot yet', r.take ?? ''].map(csv).join(','))].join('\n');
  if (kind === 'list') return { filename: `${base}-broll.csv`, mime: 'text/csv', content: list };
  if (kind === 'capcut') {
    const renames = kept.map((r) => `${r.clip} -> ${String(r.n).padStart(2, '0')} ${r.description}${r.clip?.replace(/^.*(\.[a-z0-9]+)$/i, '$1') ?? ''}`);
    return { filename: `${base}-capcut.txt`, mime: 'text/plain', content: [`Rename these clips, in script order:`, ...renames, '', 'B-roll list:', list].join('\n') };
  }
  const clips = kept.map((r) => `    <clip name="${r.clip ?? ''}" note="${r.description.replace(/"/g, '&quot;')}"${r.at ? ` at="${r.at}"` : ''}/>`).join('\n');
  if (kind === 'resolve') return { filename: `${base}.edl`, mime: 'text/plain', content: [`TITLE: ${piece.title}`, ...kept.map((r, i) => `${String(i + 1).padStart(3, '0')}  ${r.clip ?? ''}  V  C  * ${r.description}`)].join('\n') };
  const root = kind === 'fcp' ? 'fcpxml version="1.10"' : 'xmeml version="4"';
  return {
    filename: `${base}.${kind === 'fcp' ? 'fcpxml' : 'xml'}`,
    mime: 'application/xml',
    content: `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Placeholder from CDE phase 1: the clips in script order. -->\n<${root}>\n  <sequence name="${piece.title.replace(/"/g, '&quot;')}">\n${clips}\n  </sequence>\n</${root.split(' ')[0]}>\n`,
  };
}
