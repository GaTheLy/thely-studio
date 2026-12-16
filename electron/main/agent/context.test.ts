import { describe, expect, it } from 'vitest';
import { seedDb } from '../../../src/api/mock/seed';
import { buildSystemPrompt } from './context';

describe('buildSystemPrompt (P0.4 voice, language, and craft rubrics)', () => {
  it('injects Indonesian language, register, preserved voice samples, and scopes Rule 6 to chat commentary only', () => {
    const db = seedDb();
    db.settings.readingWordsPerSecond = 2.1;
    db.settings.voice = {
      ...db.settings.voice,
      language: 'id',
      register: 'Bahasa Indonesia santai (aku/kamu, istilah tech Inggris)',
      samples: ['Jujur, kemarin aku sempat ragu sama laptop ini. Tapi setelah tes 48 jam, hasilnya beda banget.'],
      avoid: ['game-changer', 'revolutionize'],
    };

    const pieceId = Object.keys(db.pieces)[0] ?? 'p1';
    const prompt = buildSystemPrompt(db, '2026-12-15', `piece:${pieceId}`);

    expect(prompt).toContain('Bahasa Indonesia (id)');
    expect(prompt).toContain('Bahasa Indonesia santai (aku/kamu, istilah tech Inggris)');
    expect(prompt).toContain('Speaking pace: 2.1 words/sec.');
    expect(prompt).toContain('Jujur, kemarin aku sempat ragu sama laptop ini.');
    expect(prompt).toContain('game-changer, revolutionize');
    expect(prompt).toContain('CHAT COMMENTARY ONLY');
    expect(prompt).toContain('respect stage locks');
    expect(prompt).toContain('When drafting Publish kit packaging');
    expect(prompt).toContain('Pre-save self-critique');
  });

  it('injects attached voice reference documents and allows prompt-driven language switching', () => {
    const db = seedDb();
    db.settings.voice = {
      ...db.settings.voice,
      language: 'auto',
      references: [
        { id: 'r1', name: 'my-video-script.srt', text: 'Ini contoh cara aku buka video tanpa basa-basi.', kind: 'file' },
      ],
    };

    const pieceId = Object.keys(db.pieces)[0] ?? 'p1';
    const prompt = buildSystemPrompt(db, '2026-12-15', `piece:${pieceId}`);

    expect(prompt).toContain('Auto (follow the creator’s prompt language)');
    expect(prompt).toContain('Always follow the language of the creator\'s current message');
    expect(prompt).toContain('[Reference: my-video-script.srt]');
    expect(prompt).toContain('Ini contoh cara aku buka video tanpa basa-basi.');
  });

  it('omits creator craft standards and voice reference documents on board and ideas threads', () => {
    const db = seedDb();
    db.settings.voice = {
      ...db.settings.voice,
      references: [
        { id: 'r1', name: 'long-ref.md', text: 'This reference should only load on piece threads.', kind: 'file' },
      ],
    };
    const boardPrompt = buildSystemPrompt(db, '2026-12-15', 'board');
    const ideasPrompt = buildSystemPrompt(db, '2026-12-15', 'ideas');
    expect(boardPrompt).not.toContain('Pre-save self-critique');
    expect(boardPrompt).not.toContain('long-ref.md');
    expect(ideasPrompt).not.toContain('Pre-save self-critique');
    expect(ideasPrompt).not.toContain('long-ref.md');
  });

  it('explicitly names create_content when a piece has an empty Script tab', () => {
    const db = seedDb();
    const piece = Object.values(db.pieces).find((p) => p.stage === 'writing') ?? Object.values(db.pieces)[0];
    expect(piece).toBeDefined();
    if (!piece) return;
    piece.stage = 'writing';
    db.scripts[piece.id] = { pieceId: piece.id, version: 1, blocks: [] };
    const prompt = buildSystemPrompt(db, '2026-12-15', `piece:${piece.id}`);
    expect(prompt).toContain('mcp__cde__create_content');
    expect(prompt).toContain(`Script: (empty — call \`mcp__cde__create_content\` with \`pieceId: "${piece.id}"\``);
  });
});
