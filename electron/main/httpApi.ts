import { randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { dirname } from 'node:path';
import type { Store } from '../../src/api/mock/store';
import { AGENT_TOOLS } from '../../src/domain/workspace';
import { runNamedToolAsync } from './httpTools';
import type { SocialIngestionService } from './research/services/socialIngestionService';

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

/**
 * Starts the token-protected local HTTP API bound strictly to 127.0.0.1 on an ephemeral port.
 * Writes `{ port, token, pid, startedAt }` to `apiInfoPath` (0o600) for cde-mcp.
 */
export async function startLocalHttpApi(
  store: Store,
  opts: { apiInfoPath?: string; socialService?: SocialIngestionService } = {},
): Promise<LocalHttpApi> {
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
          sendJson(res, 200, { ok: true, tools: AGENT_TOOLS });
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
          const { change, data } = await runNamedToolAsync(store, toolName, body, { socialService: opts.socialService });
          // The AI reads this reply, and pays for it again on every later step. The undo record can be 100 times bigger.
          const receipt = change && { id: change.id, tool: change.tool, summary: change.summary, detail: change.detail };
          sendJson(res, 200, { ok: true, ...(receipt ? { change: receipt } : {}), ...(data !== undefined ? { data } : {}) });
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
