import { describe, expect, it } from 'vitest';
import type { Piece, Script, VoiceExample } from './types';
import { extractVoiceExamples, formatVoiceMemoryPrompt, retrieveVoiceExamples, wordDiffRatio } from './voiceMemory';

const samplePiece: Piece = {
  id: 'p1',
  ideaId: 'i1',
  title: 'Testing 4 AI Note-Takers',
  format: 'long-video',
  stage: 'scheduled',
  scriptStyle: 'doc',
  hasShotList: false,
  findIds: [],
  createdBy: 'user',
};

describe('voiceMemory (Sprint 4 Living Voice Corpus)', () => {
  it('filters out trivial typo fixes and captures meaningful Before -> After edit diffs plus Hook and CTA', () => {
    const script: Script = {
      pieceId: 'p1',
      version: 1,
      blocks: [
        {
          id: 'b1',
          audio: 'Aku bayar empat AI note-taker sebulan penuh — cuma satu yang beneran kepake.',
          agentOriginal: 'Hey everyone, welcome back to the channel! Today we are testing four AI note-takers.',
          author: 'user',
          userEdited: true,
        },
        {
          id: 'b2',
          audio: 'The second app missed every third name during client calls.',
          agentOriginal: 'The second app missed every third name during client calls!', // trivial punctuation only
          author: 'user',
          userEdited: true,
        },
        {
          id: 'b3',
          audio: 'Kalau kamu mau link perbandingan lengkapnya, cek deskripsi di bawah ya.',
          author: 'user',
          userEdited: true,
        },
      ],
    };

    expect(wordDiffRatio('hello world test', 'hello world test!')).toBe(0);

    const extracted = extractVoiceExamples(samplePiece, script, 'pillar-ai', '2026-12-16T01:00:00');
    const diffs = extracted.filter((e) => e.kind === 'edit-diff');
    expect(diffs).toHaveLength(1);
    expect(diffs[0]?.beforeText).toContain('Hey everyone');
    expect(diffs[0]?.afterText).toContain('Aku bayar empat AI note-taker');

    const cta = extracted.find((e) => e.kind === 'cta');
    expect(cta?.afterText).toContain('cek deskripsi di bawah');
  });

  it('ranks pinned, matching format/pillar, and edit-diff examples first within the char budget', () => {
    const all: VoiceExample[] = [
      {
        id: 'v1',
        pieceId: 'p1',
        pieceTitle: 'Old short',
        format: 'short',
        pillarId: 'pillar-other',
        kind: 'hook',
        afterText: 'Unrelated short hook.',
        createdAt: '2026-12-10T10:00:00',
      },
      {
        id: 'v2',
        pieceId: 'p2',
        pieceTitle: 'Matching long video',
        format: 'long-video',
        pillarId: 'pillar-ai',
        kind: 'edit-diff',
        beforeText: 'Welcome back everyone to another video.',
        afterText: 'Langsung aja, ini tiga hal yang bikin workflow AI kamu lemot.',
        createdAt: '2026-12-12T10:00:00',
      },
      {
        id: 'v3',
        pieceId: 'p3',
        pieceTitle: 'Pinned favorite',
        format: 'short',
        kind: 'hook',
        afterText: 'Jangan beli mic mahal sebelum dengar tes ini.',
        pinned: true,
        createdAt: '2026-12-11T10:00:00',
      },
    ];

    const picked = retrieveVoiceExamples(all, { format: 'long-video', pillarId: 'pillar-ai', maxExamples: 2 });
    expect(picked.map((p) => p.id)).toEqual(['v2', 'v3']);

    const lines = formatVoiceMemoryPrompt(picked);
    expect(lines.join('\n')).toContain('[Edit preference] Agent wrote:');
    expect(lines.join('\n')).toContain('[Hook example]');
  });
});
