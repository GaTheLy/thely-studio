import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AGENT_TOOLS } from '../../src/domain/workspace';
import { createSqliteStore, type SqliteStore } from '../main/db/sqliteStore';
import { startLocalHttpApi, type LocalHttpApi } from '../main/httpApi';
import { createCdeMcpServer } from './index';

const tempDirs: string[] = [];
const stores: SqliteStore[] = [];
const apis: LocalHttpApi[] = [];

afterEach(async () => {
  while (apis.length > 0) await apis.pop()?.close();
  while (stores.length > 0) stores.pop()?.close();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('P3.2 cde-mcp stdio MCP server', () => {
  it('lists every tool but make_pieces, executes reschedule via api.json, and records a receipt with Undo', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cde-mcp-'));
    tempDirs.push(dir);
    const apiInfoPath = join(dir, 'api.json');

    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const httpApi = await startLocalHttpApi(store, { apiInfoPath });
    apis.push(httpApi);

    const server = createCdeMcpServer({ apiInfoPath });
    const client = new Client({ name: 'test-client', version: '0.1.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const listed = await client.listTools();
    expect(listed.tools.map((t) => t.name)).toEqual(AGENT_TOOLS.filter((t) => t !== 'make_pieces'));

    const target = Object.values(store.read().outputs).find((o) => o.scheduledAt && o.status !== 'posted');
    expect(target).toBeDefined();
    if (!target || !target.scheduledAt) return;
    const origTime = target.scheduledAt;

    const result = await client.callTool({
      name: 'reschedule',
      arguments: { kind: 'output', id: target.id, to: '2026-12-23T19:00' },
    });
    expect(result.isError).toBeFalsy();
    const content = result.content as { type: string; text: string }[];
    const parsed = JSON.parse(content[0]?.text ?? '{}') as { ok: boolean; change?: { id: string; tool: string } };
    expect(parsed.ok).toBe(true);
    expect(parsed.change?.tool).toBe('reschedule');
    expect(store.read().outputs[target.id]?.scheduledAt).toBe('2026-12-23T19:00');

    // Undo restores the original scheduled time
    if (parsed.change) {
      store.undo(parsed.change.id);
      expect(store.read().outputs[target.id]?.scheduledAt).toBe(origTime);
    }

    await client.close();
    await server.close();
  });

  it('returns an MCP tool error when arguments are invalid', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const httpApi = await startLocalHttpApi(store);
    apis.push(httpApi);

    const server = createCdeMcpServer({ connection: { port: httpApi.port, token: httpApi.token } });
    const client = new Client({ name: 'test-client', version: '0.1.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const bad = await client.callTool({ name: 'reschedule', arguments: { kind: 'output' } });
    expect(bad.isError).toBe(true);

    await client.close();
    await server.close();
  });

  it('scopes listed tools by thread when CDE_THREAD is provided', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const httpApi = await startLocalHttpApi(store);
    apis.push(httpApi);

    const server = createCdeMcpServer({ connection: { port: httpApi.port, token: httpApi.token }, thread: 'ideas' });
    const client = new Client({ name: 'test-client', version: '0.1.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const listed = await client.listTools();
    const names = listed.tools.map((t) => t.name);
    expect(names).toContain('suggest_ideas');
    expect(names).toContain('research_topic');
    expect(names).not.toContain('set_shot_list');
    expect(names).not.toContain('enter_results');
    expect(names.length).toBeLessThan(AGENT_TOOLS.length);

    await client.close();
    await server.close();
  });

  it('includes create_content and script/production tools on piece:* threads', async () => {
    const store = createSqliteStore(':memory:', 'seed');
    stores.push(store);
    const httpApi = await startLocalHttpApi(store);
    apis.push(httpApi);

    const server = createCdeMcpServer({ connection: { port: httpApi.port, token: httpApi.token }, thread: 'piece:p-1' });
    const client = new Client({ name: 'test-client', version: '0.1.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const listed = await client.listTools();
    const names = listed.tools.map((t) => t.name);
    expect(names).toContain('create_content');
    expect(names).toContain('suggest_edit');
    expect(names).toContain('save_draft');
    expect(names).toContain('propose_variations');
    expect(names).toContain('set_shot_list');
    expect(names).toContain('set_cut_list');
    expect(names).toContain('enter_results');
    expect(names).not.toContain('propose_plan');

    await client.close();
    await server.close();
  });
});
