import type { BrollRow } from './edit';
import type { Piece } from './types';

function xmlEsc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function slugOf(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'timeline';
}

function fileUrl(folder: string | undefined, clip: string): string {
  const raw = folder ? `${folder.replace(/\/$/, '')}/${clip}` : `/${clip.replace(/^\/+/, '')}`;
  const encoded = raw.split('/').map(encodeURIComponent).join('/');
  return `file://${encoded.startsWith('/') ? encoded : `/${encoded}`}`;
}

export interface TimelineClip {
  n: number;
  description: string;
  clip: string;
  durationSec: number;
  fps: number;
  at?: string;
}

function linkedClips(rows: BrollRow[]): TimelineClip[] {
  return rows
    .filter((r): r is BrollRow & { clip: string } => Boolean(r.clip))
    .map((r) => ({
      n: r.n,
      description: r.description,
      clip: r.clip,
      durationSec: r.durationSec && r.durationSec > 0 ? Math.round(r.durationSec) : 5,
      fps: r.fps && r.fps > 0 ? Math.round(r.fps) : 30,
      at: r.at,
    }));
}

/**
 * Generates an Apple FCPXML v1.10 timeline (`.fcpxml`) for Final Cut Pro and DaVinci Resolve,
 * laying kept takes sequentially on the primary storyline in script order.
 */
export function fcpxmlTimeline(
  piece: Piece,
  rows: BrollRow[],
): { filename: string; mime: string; content: string } {
  const clips = linkedClips(rows);
  const fps = clips[0]?.fps ?? 30;
  const totalSec = clips.reduce((sum, c) => sum + c.durationSec, 0);

  const assets = clips
    .map((c, idx) => {
      const id = `r${idx + 2}`;
      const src = xmlEsc(fileUrl(piece.footageFolder, c.clip));
      return `    <asset id="${id}" name="${xmlEsc(c.clip)}" start="0s" duration="${c.durationSec}s" hasVideo="1" hasAudio="1" format="r1">\n      <media-rep kind="original-media" src="${src}" />\n    </asset>`;
    })
    .join('\n');

  let offset = 0;
  const spineClips = clips
    .map((c, idx) => {
      const ref = `r${idx + 2}`;
      const line = `            <asset-clip ref="${ref}" offset="${offset}s" name="${xmlEsc(`${String(c.n).padStart(2, '0')} ${c.description}`)}" duration="${c.durationSec}s" start="0s" />`;
      offset += c.durationSec;
      return line;
    })
    .join('\n');

  const content = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE fcpxml>',
    '<fcpxml version="1.10">',
    '  <resources>',
    `    <format id="r1" frameDuration="1/${fps}s" width="1920" height="1080" />`,
    assets,
    '  </resources>',
    '  <library>',
    `    <event name="${xmlEsc(piece.title)}">`,
    `      <project name="${xmlEsc(piece.title)}">`,
    `        <sequence format="r1" duration="${totalSec}s" tcStart="0s" tcFormat="NDF">`,
    '          <spine>',
    spineClips,
    '          </spine>',
    '        </sequence>',
    '      </project>',
    '    </event>',
    '  </library>',
    '</fcpxml>',
    '',
  ].join('\n');

  return { filename: `${slugOf(piece.title)}.fcpxml`, mime: 'application/xml', content };
}

/**
 * Generates a Final Cut 7 XML v4 timeline (`.xml`) for Adobe Premiere Pro and DaVinci Resolve.
 */
export function premiereXmlTimeline(
  piece: Piece,
  rows: BrollRow[],
): { filename: string; mime: string; content: string } {
  const clips = linkedClips(rows);
  const fps = clips[0]?.fps ?? 30;
  const totalFrames = clips.reduce((sum, c) => sum + c.durationSec * fps, 0);

  let cursor = 0;
  const clipItems = clips
    .map((c, idx) => {
      const durFrames = c.durationSec * fps;
      const start = cursor;
      const end = cursor + durFrames;
      cursor = end;
      const pathUrl = xmlEsc(fileUrl(piece.footageFolder, c.clip));
      return [
        `          <clipitem id="clipitem-${idx + 1}">`,
        `            <name>${xmlEsc(`${String(c.n).padStart(2, '0')} ${c.description}`)}</name>`,
        `            <duration>${durFrames}</duration>`,
        `            <rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>`,
        `            <start>${start}</start>`,
        `            <end>${end}</end>`,
        `            <in>0</in>`,
        `            <out>${durFrames}</out>`,
        `            <file id="file-${idx + 1}">`,
        `              <name>${xmlEsc(c.clip)}</name>`,
        `              <pathurl>${pathUrl}</pathurl>`,
        `              <rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>`,
        `              <duration>${durFrames}</duration>`,
        '            </file>',
        '          </clipitem>',
      ].join('\n');
    })
    .join('\n');

  const content = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE xmeml>',
    '<xmeml version="4">',
    '  <sequence>',
    `    <name>${xmlEsc(piece.title)}</name>`,
    `    <duration>${totalFrames}</duration>`,
    `    <rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>`,
    '    <media>',
    '      <video>',
    '        <track>',
    clipItems,
    '        </track>',
    '      </video>',
    '    </media>',
    '  </sequence>',
    '</xmeml>',
    '',
  ].join('\n');

  return { filename: `${slugOf(piece.title)}-premiere.xml`, mime: 'application/xml', content };
}

export interface CapCutManifest {
  folderName: string;
  entries: { order: number; targetName: string; sourceName: string; description: string; at?: string }[];
  shotMapText: string;
}

/** Builds a numbered CapCut-ready folder manifest (`01_SC01_T2.mp4` + `shot-map.txt`). */
export function capcutManifest(piece: Piece, rows: BrollRow[]): CapCutManifest {
  const clips = linkedClips(rows);
  const entries = clips.map((c, idx) => {
    const order = idx + 1;
    const prefix = String(order).padStart(2, '0');
    return {
      order,
      targetName: `${prefix}_${c.clip}`,
      sourceName: c.clip,
      description: c.description,
      at: c.at,
    };
  });

  const lines = [
    `${piece.title} — CapCut shot map`,
    `Drag the numbered clips in this folder straight into CapCut in order.`,
    '',
    ...entries.map((e) => `${e.targetName}  |  ${e.at ?? '--:--'}  |  ${e.description}`),
    '',
  ];

  return {
    folderName: `${slugOf(piece.title)}-capcut`,
    entries,
    shotMapText: lines.join('\n'),
  };
}
