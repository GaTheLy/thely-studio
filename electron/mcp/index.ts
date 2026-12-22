import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mcpToolsForThread } from './tools';

export interface ApiConnection {
  port: number;
  token: string;
}

export function loadApiConnection(apiInfoPath?: string): ApiConnection {
  const path =
    apiInfoPath ??
    process.env['CDE_API_INFO'] ??
    join(homedir(), 'Library', 'Application Support', 'TheLy', 'api.json');
  const raw = readFileSync(path, 'utf8');
  const parsed = JSON.parse(raw) as Partial<ApiConnection>;
  if (typeof parsed.port !== 'number' || typeof parsed.token !== 'string') {
    throw new Error(`Invalid TheLy API info file at ${path}`);
  }
  return { port: parsed.port, token: parsed.token };
}

export interface CreateCdeMcpOptions {
  apiInfoPath?: string;
  connection?: ApiConnection;
  thread?: string;
  silentReceipts?: boolean;
}

/**
 * Creates the stdio MCP server exposing CDE's named tools (AGENT_TOOLS), scoped to the thread.
 * Every tool call is forwarded over 127.0.0.1 with Bearer auth to CDE's Local HTTP API,
 * so every write runs inside SQLite with receipts and safe Undo.
 */
export function createCdeMcpServer(opts: CreateCdeMcpOptions = {}): Server {
  const server = new Server(
    { name: 'cde-mcp', version: '0.1.0' },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: mcpToolsForThread(opts.thread ?? process.env['CDE_THREAD']),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const { name, arguments: rawArgs } = req.params;
    // Product rule 4: nothing reaches the board without user approval on a Proposal card.
    if (name === 'make_pieces') {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Nothing reaches the board without approval. Use propose_plan first so the creator can approve it.' }],
      };
    }
    const args = rawArgs && typeof rawArgs === 'object' ? { ...(rawArgs as Record<string, unknown>) } : {};
    delete args.approved;
    const thread = opts.thread ?? process.env['CDE_THREAD'];
    if (thread && !('thread' in args)) args.thread = thread;
    const silent = opts.silentReceipts ?? process.env['CDE_SILENT_RECEIPTS'] === '1';
    if (silent && !('silent' in args)) args.silent = true;

    try {
      const conn = opts.connection ?? loadApiConnection(opts.apiInfoPath);
      const res = await fetch(`http://127.0.0.1:${conn.port}/tools/${encodeURIComponent(name)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${conn.token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(args),
      });
      const json = (await res.json()) as { ok: boolean; error?: string; change?: unknown; data?: unknown };
      if (!res.ok || !json.ok) {
        return {
          isError: true,
          content: [{ type: 'text', text: json.error ?? `Tool ${name} failed (${res.status}).` }],
        };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(json) }],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        isError: true,
        content: [{ type: 'text', text: message }],
      };
    }
  });

  return server;
}

function isMainEntry(): boolean {
  const arg = process.argv[1];
  if (!arg) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(arg));
  } catch {
    return fileURLToPath(import.meta.url) === resolve(arg);
  }
}

if (isMainEntry()) {
  const server = createCdeMcpServer();
  const transport = new StdioServerTransport();
  void server.connect(transport);
}
