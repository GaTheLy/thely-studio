import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { DbEvent } from '../../src/api/types';
import { AGENT_TOOLS } from '../../src/domain/workspace';
import { makePiecesTool } from '../../src/api/mock/tools';
import { localIsoDate, serviceToday } from './clock';
import { createSqliteStore, type SqliteStore } from './db/sqliteStore';
import { startLocalHttpApi, type LocalApiInfo, type LocalHttpApi } from './httpApi';

const tempDirs: string[] = [];
const stores: SqliteStore[] = [];
const servers: LocalHttpApi[] = [];

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'cde-http-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (servers.length > 0) {
    await servers.pop()?.close();
  }
  while (stores.length > 0) {
    stores.pop()?.close();
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('P2.4 Local HTTP API', () => {
  it('requires a valid bearer token and writes user-only api.json', async () => {
    const dir = tempDir();
    const apiInfoPath = join(dir, 'api.json');
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const api = await startLocalHttpApi(store, { apiInfoPath });
    servers.push(api);

    expect(existsSync(apiInfoPath)).toBe(true);
    const mode = statSync(apiInfoPath).mode & 0o777;
    expect(mode).toBe(0o600);
    const info = JSON.parse(readFileSync(apiInfoPath, 'utf8')) as LocalApiInfo;
    expect(info.port).toBe(api.port);
    expect(info.token).toBe(api.token);

    const noAuth = await fetch(`http://127.0.0.1:${api.port}/health`);
    expect(noAuth.status).toBe(401);

    const badAuth = await fetch(`http://127.0.0.1:${api.port}/health`, {
      headers: { Authorization: 'Bearer wrong-token' },
    });
    expect(badAuth.status).toBe(401);

    const ok = await fetch(`http://127.0.0.1:${api.port}/health`, {
      headers: { Authorization: `Bearer ${api.token}` },
    });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { ok: boolean; tools: string[] };
    expect(body.ok).toBe(true);
    expect(body.tools).toContain('reschedule');

    await api.close();
    servers.pop();
    expect(existsSync(apiInfoPath)).toBe(false);
  });

  it('moves a post via POST /tools/reschedule, records a receipt in the agent panel, and supports Undo', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const api = await startLocalHttpApi(store);
    servers.push(api);

    const events: DbEvent[] = [];
    const unsub = store.subscribe((e) => events.push(e));

    const target = Object.values(store.read().outputs).find((o) => o.scheduledAt && o.status !== 'posted');
    expect(target).toBeDefined();
    if (!target || !target.scheduledAt) return;
    const origTime = target.scheduledAt;

    const res = await fetch(`http://127.0.0.1:${api.port}/tools/reschedule`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${api.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ kind: 'output', id: target.id, to: '2026-12-22T19:00' }),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { ok: boolean; change: { id: string; tool: string } };
    expect(data.ok).toBe(true);
    expect(data.change.tool).toBe('reschedule');

    // Output moved in store
    expect(store.read().outputs[target.id]?.scheduledAt).toBe('2026-12-22T19:00');
    // Receipt message posted to board thread so agent panel shows it with Undo
    const boardMsgs = Object.values(store.read().messages).filter((m) => m.thread === 'board');
    expect(boardMsgs.some((m) => m.changeIds.includes(data.change.id))).toBe(true);
    expect(events.some((e) => e.type === 'changed')).toBe(true);

    // Undo puts the post right back
    store.undo(data.change.id);
    expect(store.read().outputs[target.id]?.scheduledAt).toBe(origTime);
    expect(store.read().changes[data.change.id]?.undone).toBe(true);

    unsub();
  });

  it('returns 404 for unknown tools and 400 for invalid payloads', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const api = await startLocalHttpApi(store);
    servers.push(api);

    const unknown = await fetch(`http://127.0.0.1:${api.port}/tools/nope`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${api.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(unknown.status).toBe(404);

    const bad = await fetch(`http://127.0.0.1:${api.port}/tools/reschedule`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${api.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'output' }),
    });
    expect(bad.status).toBe(400);

    const malformed = await fetch(`http://127.0.0.1:${api.port}/tools/%E0%A4%A`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${api.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(malformed.status).toBe(400);
  });

  it('respects product rule 2 in save_draft: suggests instead of overwriting user-edited fields', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const api = await startLocalHttpApi(store);
    servers.push(api);

    const out = Object.values(store.read().outputs)[0];
    expect(out).toBeDefined();
    if (!out) return;
    store.write((tx) => tx.update('pieces', out.pieceId, { stage: 'scheduled' }));

    store.write((tx) => tx.update('outputs', out.id, { caption: 'My own caption', userEdited: ['caption'] }));

    const res = await fetch(`http://127.0.0.1:${api.port}/tools/save_draft`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${api.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ outputId: out.id, caption: 'Agent rewrite' }),
    });
    expect(res.status).toBe(200);
    const updated = store.read().outputs[out.id];
    expect(updated?.caption).toBe('My own caption');
    expect(updated?.suggestion?.field).toBe('caption');
    expect(updated?.suggestion?.text).toBe('Agent rewrite');

    // A follow-up revision replaces the agent's own pending suggestion without touching the user's caption
    const res2 = await fetch(`http://127.0.0.1:${api.port}/tools/save_draft`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${api.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ outputId: out.id, caption: 'Longer 100-word agent rewrite' }),
    });
    expect(res2.status).toBe(200);
    const updated2 = store.read().outputs[out.id];
    expect(updated2?.caption).toBe('My own caption');
    expect(updated2?.suggestion?.text).toBe('Longer 100-word agent rewrite');
  });

  it('uses real Mac date on empty workspace and fixed 2026-12-12 on demo seed data', () => {
    const fixedNow = new Date(2027, 0, 15, 10, 0, 0); // 2027-01-15
    expect(localIsoDate(fixedNow)).toBe('2027-01-15');

    const store = createSqliteStore(':memory:', 'empty');
    stores.push(store);
    expect(serviceToday(store, fixedNow)).toBe('2027-01-15');

    store.reset('seed');
    expect(serviceToday(store, fixedNow)).toBe('2026-12-12');

    store.reset('empty');
    expect(serviceToday(store, fixedNow)).toBe('2027-01-15');
  });

  it('exposes and executes all 17 AGENT_TOOLS over HTTP with receipts, Undo, and product rules', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const api = await startLocalHttpApi(store);
    servers.push(api);

    const callTool = async (tool: string, body: Record<string, unknown>) => {
      const res = await fetch(`http://127.0.0.1:${api.port}/tools/${tool}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${api.token}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { ok: boolean; change?: { id: string; tool: string }; data?: Record<string, unknown>; error?: string };
      return { status: res.status, json };
    };

    // /health advertises all 17 AGENT_TOOLS
    const health = (await (await fetch(`http://127.0.0.1:${api.port}/health`, { headers: { Authorization: `Bearer ${api.token}` } })).json()) as { tools: string[] };
    expect(health.tools).toEqual([...AGENT_TOOLS]);

    // 1. research_topic
    const rResearch = await callTool('research_topic', { question: 'Best mic arms', findings: ['Low-profile arms win'], sources: ['r/podcasting'] });
    expect(rResearch.status).toBe(200);
    expect(rResearch.json.change?.tool).toBe('research_topic');

    // 2. save_find
    const rFind = await callTool('save_find', { title: 'Shure MV7+ review', source: 'YouTube', why: '12k views in 2 days' });
    expect(rFind.status).toBe(200);
    expect(rFind.json.change?.tool).toBe('save_find');

    // 3. suggest_ideas (adds one idea)
    const rIdea = await callTool('suggest_ideas', { title: 'Desk cable management', suggestedFormat: 'short' });
    expect(rIdea.status).toBe(200);
    const ideaId = rIdea.json.data?.ideaId as string;
    expect(ideaId).toBeDefined();

    // 4. write_brief
    const rBrief = await callTool('write_brief', { ideaId, sources: [{ title: 'Cable tray guide' }], prep: [{ text: 'Film under-desk before shot' }] });
    expect(rBrief.status).toBe(200);
    expect(rBrief.json.change?.tool).toBe('write_brief');

    // 5. propose_plan (Rule 4: posts Proposal card, does NOT create pieces directly)
    const piecesBefore = Object.keys(store.read().pieces).length;
    const rPropose = await callTool('propose_plan', { ideaIds: [ideaId] });
    expect(rPropose.status).toBe(200);
    expect(Object.keys(store.read().pieces).length).toBe(piecesBefore);
    const propMsg = store.read().messages[rPropose.json.data?.messageId as string];
    expect(propMsg?.choice?.kind).toBe('proposal');

    // 6. make_pieces is only ever the creator's button (Rule 4); a published piece has every tab open
    expect((await callTool('make_pieces', { approved: true, rows: [{ ideaId, publishDate: '2026-12-22' }] })).status).toBe(400);
    const { ids } = makePiecesTool(
      store,
      [{ ideaId, title: 'Desk cable management', format: 'short', platforms: ['shorts'], publishDate: '2026-12-22', hoursThisWeek: 1, work: [], findIds: [] }],
      { summary: '1 piece', detail: 'Desk cable management' },
    );
    const pieceId = ids[0];
    expect(pieceId).toBeDefined();
    if (!pieceId) return;
    store.write((tx) => tx.update('pieces', pieceId, { stage: 'published' }));

    // 7a. suggest_edit rejects an empty script instead of emitting a bogus receipt
    const rBadSuggest = await callTool('suggest_edit', { pieceId, edits: [{ blockId: 'missing', text: 'Nope' }] });
    expect(rBadSuggest.status).toBe(400);
    expect(rBadSuggest.json.error).toContain('create_content');

    // 7. create_content (drafts script on untouched piece)
    const rContent = await callTool('create_content', { pieceId, blocks: [{ audio: 'Stop hiding cables with tape.' }, { audio: 'Use one tray instead.' }] });
    expect(rContent.status).toBe(200);
    expect(rContent.json.change?.tool).toBe('create_content');
    const firstBlockId = store.read().scripts[pieceId]?.blocks[0]?.id ?? '';

    // 8. suggest_edit
    const rSuggest = await callTool('suggest_edit', { pieceId, edits: [{ blockId: firstBlockId, text: 'Ditch the zip ties for good.' }] });
    expect(rSuggest.status).toBe(200);
    expect(rSuggest.json.change?.tool).toBe('suggest_edit');

    // 9. propose_variations (hooks)
    const rHooks = await callTool('propose_variations', { pieceId, kind: 'hooks', options: ['My 5-minute cable fix', 'Why your desk still looks messy'] });
    expect(rHooks.status).toBe(200);
    expect(rHooks.json.change?.tool).toBe('propose_variations');

    // 10. set_shot_list
    const rShots = await callTool('set_shot_list', { pieceId, shots: [{ description: 'Before shot under desk' }, { description: 'After shot with tray' }] });
    expect(rShots.status).toBe(200);
    const pieceShots = Object.values(store.read().shots).filter((s) => s.pieceId === pieceId);
    expect(pieceShots.length).toBe(2);

    // 11. set_cut_list
    const rCut = await callTool('set_cut_list', { pieceId, shotIds: [pieceShots[1]?.id ?? '', pieceShots[0]?.id ?? ''] });
    expect(rCut.status).toBe(200);
    expect(rCut.json.change?.tool).toBe('set_cut_list');

    // 12. add_output
    const rOut = await callTool('add_output', { pieceId, platform: 'tiktok', kind: 'crosspost', label: 'TikTok cut', scheduledAt: '2026-12-23T18:00' });
    expect(rOut.status).toBe(200);
    const outId = rOut.json.data?.outputId as string;
    expect(outId).toBeDefined();

    // 13. reschedule
    const rMove = await callTool('reschedule', { kind: 'output', id: outId, to: '2026-12-24T19:00' });
    expect(rMove.status).toBe(200);
    expect(store.read().outputs[outId]?.scheduledAt).toBe('2026-12-24T19:00');

    // 14. save_draft
    const rDraft = await callTool('save_draft', { outputId: outId, caption: 'Clean desk in 5 minutes.' });
    expect(rDraft.status).toBe(200);

    // 15. add_task
    const rTask = await callTool('add_task', { pieceId, title: 'Link tray in pinned comment' });
    expect(rTask.status).toBe(200);
    expect(rTask.json.change?.tool).toBe('add_task');

    // 16. enter_results + Undo
    const rRes = await callTool('enter_results', { outputId: outId, views: 4200, saves: 310 });
    expect(rRes.status).toBe(200);
    expect(store.read().results[outId]?.views).toBe(4200);
    if (rRes.json.change) {
      store.undo(rRes.json.change.id);
      expect(store.read().results[outId]).toBeUndefined();
    }

    // 17. get_analytics (read-only, Rule 10)
    const rAnalytics = await callTool('get_analytics', {});
    expect(rAnalytics.status).toBe(200);
    expect(rAnalytics.json.change).toBeUndefined();
    expect(typeof rAnalytics.json.data?.resultCount).toBe('number');

    // 18. update_strategy (pillars + voice)
    const rStrat = await callTool('update_strategy', {
      addPillars: [{ name: 'ML Theory', description: 'Deep dives on math and generalization' }],
      addGuardrails: ['No clickbait'],
      voice: { addRules: ['Define every symbol.'] },
    });
    expect(rStrat.status).toBe(200);
    const mlPillar = store.read().settings.strategy.pillars.find((p) => p.name === 'ML Theory');
    expect(mlPillar).toBeDefined();
    expect(store.read().settings.voice.rules).toContain('Define every symbol.');

    // 19. update_idea + write_brief with notes
    const rUpdIdea = await callTool('update_idea', {
      ideaId,
      title: 'Double descent explained',
      suggestedFormat: 'long-video',
      pillarId: mlPillar?.id,
    });
    expect(rUpdIdea.status).toBe(200);
    expect(store.read().ideas[ideaId]?.title).toBe('Double descent explained');
    expect(store.read().ideas[ideaId]?.pillarId).toBe(mlPillar?.id);

    const rNotes = await callTool('write_brief', { ideaId, notes: 'Cover Belkin 2019 and Nakkiran 2019.' });
    expect(rNotes.status).toBe(200);
    expect(store.read().ideas[ideaId]?.notes).toContain('Belkin 2019');

    // 19b. write_brief replace/clear flags + atomic 1-click Undo
    const beforeReplace = store.read().ideas[ideaId];
    expect(beforeReplace?.brief.sources.length).toBeGreaterThan(0);
    const rReplace = await callTool('write_brief', {
      ideaId,
      notes: 'Desktop-only promo brief.',
      replaceNotes: true,
      replaceSources: true,
      sources: [],
      replacePrep: true,
      prep: [{ text: 'Capture Mac demo' }],
    });
    expect(rReplace.status).toBe(200);
    const afterReplace = store.read().ideas[ideaId];
    expect(afterReplace?.notes).toBe('Desktop-only promo brief.');
    expect(afterReplace?.brief.sources).toEqual([]);
    expect(afterReplace?.brief.prep.map((p) => p.text)).toEqual(['Capture Mac demo']);
    const replaceChangeId = rReplace.json.change?.id;
    expect(replaceChangeId).toBeTruthy();
    if (replaceChangeId) store.undo(replaceChangeId);
    const afterUndo = store.read().ideas[ideaId];
    expect(afterUndo?.notes).toBe(beforeReplace?.notes);
    expect(afterUndo?.brief.sources).toEqual(beforeReplace?.brief.sources);
    expect(afterUndo?.brief.prep).toEqual(beforeReplace?.brief.prep);

    // 20. search_workspace (read-only) + save_draft extended fields
    const rSearch = await callTool('search_workspace', { query: 'Double descent', scope: 'ideas' });
    expect(rSearch.status).toBe(200);
    expect(rSearch.json.change).toBeUndefined();
    expect(Array.isArray(rSearch.json.data?.ideas)).toBe(true);
    expect((rSearch.json.data?.ideas as { id: string }[]).some((i) => i.id === ideaId)).toBe(true);

    const rDraftExt = await callTool('save_draft', {
      outputId: outId,
      description: 'Full YouTube description with chapters.',
      hashtags: ['#mltheory', 'ai'],
      tags: ['machine learning', 'double descent'],
    });
    expect(rDraftExt.status).toBe(200);
    expect(store.read().outputs[outId]?.description).toBe('Full YouTube description with chapters.');
    expect(store.read().outputs[outId]?.hashtags).toEqual(['mltheory', 'ai']);
    expect(store.read().outputs[outId]?.tags).toEqual(['machine learning', 'double descent']);
  });
});
