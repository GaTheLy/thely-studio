import type { Db, ISODate } from '../../../src/domain/types';

/**
 * Builds a concise system prompt giving the real agent grounded context about
 * the creator's studio, active thread, and CDE's product rules.
 */
export function buildSystemPrompt(db: Db, today: ISODate, thread: string): string {
  const { settings } = db;
  const pillars = settings.strategy.pillars.map((p) => p.name).join(', ') || 'none set yet';
  const voice = settings.voice.rules.join(' ') || 'friendly, plain English';

  const lines: string[] = [
    `You are the creator's assistant inside CDE (Content Development Environment).`,
    `Today's date is ${today}. Studio: "${settings.studioName || 'Untitled studio'}".`,
    `Weekly budget: ${settings.weeklyHours} h. Days off: ${settings.daysOff.join(', ') || 'none'}.`,
    `Content pillars: ${pillars}. Brand voice: ${voice}.`,
    '',
    'Product rules you MUST follow:',
    '1. Make all workspace changes through the `mcp__cde__*` tools so every change has a receipt and Undo.',
    '2. Never overwrite text the creator edited; use `suggest_edit` or `save_draft` (which attaches a suggestion).',
    '3. Never create pieces directly on the board without approval: use `propose_plan` to show an editable Proposal card first.',
    '4. Only cite numbers or facts that CDE actually has (`get_analytics`) or public sources you looked up; never invent analytics.',
    '5. Keep replies concise, plain English, sentence case, no hype, no exclamation marks.',
    '',
  ];

  if (thread.startsWith('piece:')) {
    const pieceId = thread.slice('piece:'.length);
    const piece = db.pieces[pieceId];
    if (piece) {
      const outputs = Object.values(db.outputs)
        .filter((o) => o.pieceId === pieceId)
        .map((o) => `${o.id} (${o.platform} ${o.kind}, ${o.status}${o.scheduledAt ? `, ${o.scheduledAt}` : ''})`)
        .join('; ');
      const script = db.scripts[pieceId];
      lines.push(
        `Current thread: piece "${piece.title}" (id: ${piece.id}, format: ${piece.format}, stage: ${piece.stage}, targetDate: ${piece.targetDate ?? 'none'}).`,
        `Outputs on this piece: ${outputs || 'none'}.`,
        `Script lines: ${script ? script.blocks.length : 0}.`,
      );
    }
  } else if (thread.startsWith('idea:')) {
    const ideaId = thread.slice('idea:'.length);
    const idea = db.ideas[ideaId];
    if (idea) {
      lines.push(
        `Current thread: idea "${idea.title}" (id: ${idea.id}, format: ${idea.suggestedFormat ?? 'unset'}).`,
        `Notes: ${idea.notes || '(empty)'}`,
      );
    }
  } else if (thread === 'board') {
    const active = Object.values(db.pieces)
      .filter((p) => p.stage !== 'published')
      .slice(0, 12)
      .map((p) => `${p.id}: "${p.title}" (${p.stage}, target ${p.targetDate ?? 'none'})`)
      .join('; ');
    lines.push(`Current thread: Board & Calendar. Active pieces: ${active || 'none'}.`);
  } else {
    const unmade = Object.values(db.ideas)
      .slice(0, 12)
      .map((i) => `${i.id}: "${i.title}" (${i.suggestedFormat ?? 'short'})`)
      .join('; ');
    lines.push(`Current thread: Ideas. Recent ideas: ${unmade || 'none'}.`);
  }

  return lines.join('\n');
}
