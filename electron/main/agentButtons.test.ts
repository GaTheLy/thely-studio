import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSqliteStore, type SqliteStore } from './db/sqliteStore';
import { startLocalHttpApi, type LocalHttpApi } from './httpApi';
import { runNamedTool } from './httpTools';
import type { AgentProvider, AgentTurnRequest } from './agent/provider';
import { createCdeService } from './service';

let store: SqliteStore | undefined;
let api: LocalHttpApi | undefined;
afterEach(async () => {
  await api?.close();
  store?.close();
  api = store = undefined;
});
const seeded = () => (store = createSqliteStore(':memory:', 'seed'));

describe('What a tool sends back to the AI', () => {
  it('is a short receipt, however many versions the script has', async () => {
    const s = seeded();
    api = await startLocalHttpApi(s);
    const piece = Object.values(s.read().pieces).find((p) => !s.read().scripts[p.id]?.blocks.some((b) => b.userEdited));
    if (!piece) throw new Error('seed has no script without edits');
    s.write((tx) => tx.update('pieces', piece.id, { stage: 'writing' }));
    const blocks = Array.from({ length: 25 }, (_, i) => ({ audio: `Line ${i}, about as long as a normal spoken sentence.` }));
    let body = '';
    for (let i = 0; i < 5; i++) {
      const res = await fetch(`http://127.0.0.1:${api.port}/tools/create_content`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${api.token}` },
        body: JSON.stringify({ pieceId: piece.id, blocks, silent: true }),
      });
      body = await res.text();
    }
    expect(body.length).toBeLessThan(500);
    const { change } = JSON.parse(body) as { change: { id: string } };
    expect(Object.keys(change)).not.toContain('undo');
    s.undo(change.id); // the full record is still in the app, so Undo works
  });
});

describe('propose_variations', () => {
  const youtube = (s: SqliteStore) => {
    const o = Object.values(s.read().outputs).find((x) => x.platform === 'youtube' && x.status !== 'posted');
    if (!o) throw new Error('seed has no YouTube post');
    s.write((tx) => tx.update('pieces', o.pieceId, { stage: 'scheduled' }));
    return o;
  };

  it("saves the AI's own thumbnail concepts, next to the ones already there", () => {
    const s = seeded();
    const o = youtube(s);
    s.write((tx) => tx.update('outputs', o.id, { thumbnails: [{ id: 'mine', text: 'MY OWN', why: 'I like it' }] }));
    const { change } = runNamedTool(s, 'propose_variations', { pieceId: o.pieceId, kind: 'thumbnails', options: [{ text: 'ONE NEURON', why: 'The video follows one.' }, 'my own'] });
    expect(s.read().outputs[o.id]?.thumbnails).toMatchObject([{ id: 'mine', text: 'MY OWN' }, { text: 'ONE NEURON', why: 'The video follows one.' }]);
    s.undo(change?.id ?? '');
    expect(s.read().outputs[o.id]?.thumbnails).toHaveLength(1);
  });

  it('saves title options without losing the current title', () => {
    const s = seeded();
    const o = youtube(s);
    s.write((tx) => tx.update('outputs', o.id, { title: 'Now', titleOptions: undefined }));
    runNamedTool(s, 'propose_variations', { pieceId: o.pieceId, kind: 'titles', options: ['A', 'B'] });
    expect(s.read().outputs[o.id]).toMatchObject({ title: 'Now', titleOptions: ['Now', 'A', 'B'] });
  });

  it('adds to title options already there', () => {
    const s = seeded();
    const o = youtube(s);
    s.write((tx) => tx.update('outputs', o.id, { title: 'Now', titleOptions: ['Now', 'Mine'] }));
    const { change } = runNamedTool(s, 'propose_variations', { pieceId: o.pieceId, kind: 'titles', options: ['Mine', 'New'] });
    expect(s.read().outputs[o.id]?.titleOptions).toEqual(['Now', 'Mine', 'New']);
    expect(change?.detail).toBe('1 title option');
  });

  it('asks which kind, instead of guessing hooks', () => {
    const s = seeded();
    const { pieceId } = youtube(s);
    expect(() => runNamedTool(s, 'propose_variations', { pieceId, options: ['A'] })).toThrow('hooks, titles or thumbnails');
    expect(() => runNamedTool(s, 'propose_variations', { pieceId, kind: 'thumbnails' })).toThrow('options');
  });
});

describe('Messages that start from a button', () => {
  const withAgent = (runTurn: AgentProvider['runTurn']) =>
    createCdeService({
      initial: 'seed',
      agentProvider: { id: 'claude', checkStatus: async (mode) => ({ provider: 'claude', installed: true, signedIn: true, mode, detail: '' }), runTurn, stop: () => undefined },
    });

  it('a comment on a script line goes to the real AI, with the line it is about', async () => {
    const seen: AgentTurnRequest[] = [];
    const service = withAgent(async (req) => {
      seen.push(req);
      return { text: 'Suggested a shorter line.', changeIds: [] };
    });
    await service.api.sendComment('piece-ai-tutors', 'sb-nt-04', 'cm-nt-1');
    const texts = () => Object.values(service.store.read().messages).filter((m) => m.thread === 'piece:piece-ai-tutors').map((m) => m.text);
    await vi.waitFor(() => expect(texts()).toContain('Suggested a shorter line.'));
    expect(seen).toHaveLength(1);
    expect(seen[0]?.thread).toBe('piece:piece-ai-tutors');
    expect(seen[0]?.prompt).toContain('sb-nt-04');
    expect(seen[0]?.prompt).toContain('suggest_edit');
    expect(texts().join()).not.toContain('in the demo');
    service.close();
  });

  it('two comments sent quickly are answered one after the other', async () => {
    const seen: string[] = [];
    let running = 0;
    const service = withAgent(async (req) => {
      expect(++running).toBe(1);
      await new Promise((r) => setTimeout(r, 20));
      running--;
      seen.push(req.prompt);
      return { text: `Answer ${seen.length}`, changeIds: [] };
    });
    const block = service.store.read().scripts['piece-ai-tutors']?.blocks.find((b) => b.id === 'sb-nt-04');
    await service.api.addComment('piece-ai-tutors', 'sb-nt-04', 'Second note');
    const second = service.store.read().scripts['piece-ai-tutors']?.blocks.find((b) => b.id === 'sb-nt-04')?.comments?.at(-1);
    await service.api.sendMessage('piece:piece-ai-tutors', 'Hello');
    await service.api.sendComment('piece-ai-tutors', 'sb-nt-04', block?.comments?.[0]?.id ?? '');
    await service.api.sendComment('piece-ai-tutors', 'sb-nt-04', second?.id ?? '');
    await vi.waitFor(() => expect(seen).toHaveLength(3));
    await vi.waitFor(() => {
      const replies = Object.values(service.store.read().messages).filter((m) => m.text.startsWith('Answer'));
      expect(replies).toHaveLength(3);
    });
    expect(seen[2]).toContain('Second note');
    service.close();
  });

  it('messages sent while the Mac slept are answered by the real AI, in order', async () => {
    const seen: string[] = [];
    const service = withAgent(async (req) => {
      seen.push(req.prompt);
      return { text: `Re: ${req.prompt}`, changeIds: [] };
    });
    await service.api.setMacAsleep(true);
    await service.api.sendMessage('ideas', 'first');
    await service.api.sendMessage('ideas', 'second');
    await service.api.setMacAsleep(false);
    expect(seen).toEqual(['first', 'second']);
    service.close();
  });
});
