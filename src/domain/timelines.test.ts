import { describe, expect, it } from 'vitest';
import type { BrollRow } from './edit';
import { capcutManifest, fcpxmlTimeline, premiereXmlTimeline } from './timelines';
import type { Piece } from './types';

const PIECE: Piece = {
  id: 'piece-1',
  title: 'Double Descent & Overfitting',
  format: 'long-video',
  stage: 'editing',
  scriptStyle: 'timed',
  hasShotList: true,
  ideaId: 'idea-1',
  findIds: [],
  createdBy: 'user',
  footageFolder: '/Users/creator/Movies/Double Descent',
};

const ROWS: BrollRow[] = [
  { shotId: 's1', n: 1, description: 'Hook & whiteboard curve', at: '0:00', clip: 'SC01_T2.mp4', take: 'take 2 of 2', durationSec: 14, fps: 30, done: true },
  { shotId: 's2', n: 2, description: 'Unshot B-roll', at: '0:20', done: false },
  { shotId: 's3', n: 3, description: 'Interpolation spike demo', at: '0:45', clip: 'SC03_T1.mov', take: 'take 1 of 1', durationSec: 22, fps: 30, done: true },
];

describe('P4b.3 Editor timeline exports', () => {
  it('generates valid escaped FCPXML v1.10 with real durations and offsets', () => {
    const out = fcpxmlTimeline(PIECE, ROWS);
    expect(out.filename).toBe('double-descent-overfitting.fcpxml');
    expect(out.content).toContain('<fcpxml version="1.10">');
    expect(out.content).toContain('<media-rep kind="original-media" src="file:///Users/creator/Movies/Double%20Descent/SC01_T2.mp4" />');
    expect(out.content).toContain('Double Descent &amp; Overfitting');
    expect(out.content).toContain('duration="36s"');
    expect(out.content).toContain('offset="0s"');
    expect(out.content).toContain('offset="14s"');
    expect(out.content).toContain('file:///Users/creator/Movies/Double%20Descent/SC01_T2.mp4');
    expect(out.content).not.toContain('Unshot B-roll');
  });

  it('generates valid Premiere / FCP7 XML with frame counts', () => {
    const out = premiereXmlTimeline(PIECE, ROWS);
    expect(out.filename).toBe('double-descent-overfitting-premiere.xml');
    expect(out.content).toContain('<xmeml version="4">');
    expect(out.content).toContain('<duration>1080</duration>'); // (14 + 22) * 30
    expect(out.content).toContain('<start>0</start>');
    expect(out.content).toContain('<end>420</end>');
    expect(out.content).toContain('<start>420</start>');
    expect(out.content).toContain('<end>1080</end>');
  });

  it('builds a numbered CapCut folder manifest and shot map', () => {
    const m = capcutManifest(PIECE, ROWS);
    expect(m.folderName).toBe('double-descent-overfitting-capcut');
    expect(m.entries.map((e) => e.targetName)).toEqual(['01_SC01_T2.mp4', '02_SC03_T1.mov']);
    expect(m.shotMapText).toContain('01_SC01_T2.mp4');
    expect(m.shotMapText).toContain('Interpolation spike demo');
  });
});
