import { randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { dirname } from 'node:path';
import { mockNow } from '../../src/api/mock/clock';
import { newId, type Store } from '../../src/api/mock/store';
import { reschedule } from '../../src/api/mock/tools';
import { fixLinkOrder, readScreenshot } from '../../src/api/mock/toolsPublish';
import { setShotList } from '../../src/api/mock/toolsScript';
import type { AgentChange, ISODate, ISODateTime } from '../../src/domain/types';
import { AGENT_TOOLS } from '../../src/domain/workspace';

export interface LocalApiInfo {
  port: number;
  token: string;
  pid: number;
  startedAt: string;
}

export interface LocalHttpApi {
  readonly port: number;
  readonly token: string;
  close(): Promise<void>;
}

const MAX_BODY_BYTES = 1024 * 1024;

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(payload) });
  res.end(payload);
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        settled = true;
        reject(Object.assign(new Error('Request body too large.'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          resolve(parsed as Record<string, unknown>);
        } else {
          reject(new Error('JSON body must be an object.'));
        }
      } catch {
        reject(new Error('Invalid JSON body.'));
      }
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function isAuthorized(req: IncomingMessage, expectedToken: string): boolean {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return false;
  const provided = header.slice('Bearer '.length);
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expectedToken, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function postReceiptMessage(store: Store, thread: string, text: string, change: AgentChange) {
  store.write((tx) => {
    const id = newId('msg');
    tx.put('messages', id, {
      id,
      thread,
      role: 'agent',
      text,
      changeIds: [change.id],
      at: mockNow(),
    });
  });
}

function runNamedTool(store: Store, name: string, body: Record<string, unknown>): { change: AgentChange } {
  const customThread = typeof body.thread === 'string' && body.thread.trim() ? body.thread.trim() : undefined;

  switch (name) {
    case 'reschedule': {
      const kind = body.kind;
      const id = body.id;
      const to = body.to;
      if ((kind !== 'output' && kind !== 'block') || typeof id !== 'string' || typeof to !== 'string') {
        throw new Error('reschedule requires { kind: "output" | "block", id, to }.');
      }
      const allowDayOff = body.allowDayOff === true;
      const change = reschedule(
        store,
        kind === 'output' ? { kind: 'output', id, to: to as ISODateTime } : { kind: 'block', id, to: to as ISODate },
        { allowDayOff },
      );
      postReceiptMessage(store, customThread ?? 'board', `Moved ${change.summary}: ${change.detail}.`, change);
      return { change };
    }

    case 'add_task': {
      const pieceId = body.pieceId;
      const title = body.title;
      const due = typeof body.due === 'string' ? (body.due as ISODateTime) : undefined;
      if (typeof pieceId !== 'string' || typeof title !== 'string' || !title.trim()) {
        throw new Error('add_task requires { pieceId, title }.');
      }
      const piece = store.read().pieces[pieceId];
      if (!piece) throw new Error("Couldn't find that piece.");
      const { change } = store.write(
        (tx) => {
          const id = newId('task');
          tx.put('tasks', id, { id, pieceId, title: title.trim(), due, done: false, source: { kind: 'agent' } });
        },
        { tool: 'add_task', summary: piece.title, detail: title.trim(), target: { kind: 'piece', id: pieceId } },
      );
      if (!change) throw new Error('Nothing changed.');
      postReceiptMessage(store, customThread ?? `piece:${pieceId}`, `Added a task: ${title.trim()}.`, change);
      return { change };
    }

    case 'save_draft': {
      const outputId = body.outputId;
      if (typeof outputId !== 'string') throw new Error('save_draft requires { outputId }.');
      const output = store.read().outputs[outputId];
      const piece = output && store.read().pieces[output.pieceId];
      if (!output || !piece) throw new Error("Couldn't find that post.");
      if (body.fixLinkOrder === true) {
        const change = fixLinkOrder(store, outputId);
        postReceiptMessage(store, customThread ?? `piece:${piece.id}`, `Updated ${change.summary}: ${change.detail}.`, change);
        return { change };
      }
      const updates: { field: 'caption' | 'title'; text: string }[] = [];
      if (typeof body.caption === 'string') updates.push({ field: 'caption', text: body.caption });
      if (typeof body.title === 'string') updates.push({ field: 'title', text: body.title });
      if (updates.length === 0) {
        throw new Error('save_draft requires caption, title, or fixLinkOrder.');
      }
      // Product rule 2: never overwrite a field the user edited; attach a suggestion instead.
      let next = output;
      let suggested = false;
      for (const { field, text } of updates) {
        if (next[field] === text) continue;
        if (next.userEdited?.includes(field)) {
          if (!next.suggestion) {
            next = { ...next, suggestion: { id: newId('sg'), field, text } };
            suggested = true;
          }
        } else {
          next = { ...next, [field]: text };
        }
      }
      if (next === output) {
        throw new Error('Nothing changed.');
      }
      const detail = suggested ? 'Suggested an edit on your draft' : 'Updated post draft';
      const { change } = store.write(
        (tx) => tx.put('outputs', outputId, next),
        { tool: 'save_draft', summary: piece.title, detail, target: { kind: 'output', id: outputId } },
      );
      if (!change) throw new Error('Nothing changed.');
      postReceiptMessage(store, customThread ?? `piece:${piece.id}`, `${detail} for ${piece.title}.`, change);
      return { change };
    }

    case 'set_shot_list': {
      const pieceId = body.pieceId;
      if (typeof pieceId !== 'string') throw new Error('set_shot_list requires { pieceId }.');
      const { change } = setShotList(store, pieceId);
      if (!change) throw new Error('There are no filming notes without a shot yet.');
      postReceiptMessage(store, customThread ?? `piece:${pieceId}`, `Made shots from filming notes: ${change.detail}.`, change);
      return { change };
    }

    case 'enter_results': {
      const pieceId = body.pieceId;
      if (typeof pieceId !== 'string') throw new Error('enter_results requires { pieceId }.');
      const { change } = readScreenshot(store, pieceId);
      if (!change) throw new Error('Every post that has gone out already has its numbers.');
      postReceiptMessage(store, customThread ?? `piece:${pieceId}`, 'Entered 48-hour results.', change);
      return { change };
    }

    default:
      throw Object.assign(new Error(`Unknown tool: ${name}`), { statusCode: 404 });
  }
}

export const HTTP_TOOLS = ['reschedule', 'add_task', 'save_draft', 'set_shot_list', 'enter_results'] as const;

/**
 * Starts the token-protected local HTTP API bound strictly to 127.0.0.1 on an ephemeral port.
 * Writes `{ port, token, pid, startedAt }` to `apiInfoPath` (0o600) for Phase 3's cde-mcp.
 */
export async function startLocalHttpApi(store: Store, opts: { apiInfoPath?: string } = {}): Promise<LocalHttpApi> {
  const token = randomBytes(32).toString('hex');

  const server: Server = createServer((req, res) => {
    void (async () => {
      try {
        if (!isAuthorized(req, token)) {
          sendJson(res, 401, { ok: false, error: 'Unauthorized' });
          return;
        }

        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        if (req.method === 'GET' && url.pathname === '/health') {
          sendJson(res, 200, { ok: true, tools: HTTP_TOOLS, allTools: AGENT_TOOLS });
          return;
        }

        if (req.method === 'GET' && url.pathname === '/snapshot') {
          sendJson(res, 200, { ok: true, snapshot: store.snapshot() });
          return;
        }

        if (req.method === 'POST' && url.pathname.startsWith('/tools/')) {
          let toolName: string;
          try {
            toolName = decodeURIComponent(url.pathname.slice('/tools/'.length));
          } catch {
            sendJson(res, 400, { ok: false, error: 'Malformed tool name.' });
            return;
          }
          const body = await readJsonBody(req);
          const { change } = runNamedTool(store, toolName, body);
          sendJson(res, 200, { ok: true, change });
          return;
        }

        sendJson(res, 404, { ok: false, error: 'Not found' });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode ?? 400;
        const message = err instanceof Error ? err.message : String(err);
        if (!res.headersSent) sendJson(res, status, { ok: false, error: message });
      }
    })();
  });

  const port = await new Promise<number>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind local HTTP API.'));
        return;
      }
      resolve(addr.port);
    });
  });

  if (opts.apiInfoPath) {
    mkdirSync(dirname(opts.apiInfoPath), { recursive: true });
    const info: LocalApiInfo = { port, token, pid: process.pid, startedAt: new Date().toISOString() };
    writeFileSync(opts.apiInfoPath, JSON.stringify(info, null, 2), { encoding: 'utf8', mode: 0o600 });
    chmodSync(opts.apiInfoPath, 0o600);
  }

  return {
    port,
    token,
    close() {
      if (opts.apiInfoPath) {
        try {
          rmSync(opts.apiInfoPath, { force: true });
        } catch {
          // ignore cleanup errors on exit
        }
      }
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
