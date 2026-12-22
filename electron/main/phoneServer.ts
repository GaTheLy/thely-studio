import { randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import QRCode from 'qrcode';
import { isCdeCallMethod } from '../../src/api/bridge';
import type { PhonePairingInfo, PhoneSyncStatus } from '../../src/api/types';
import { serviceNow, serviceToday } from './clock';
import type { CdeService } from './service';

const MAX_BODY_BYTES = 1024 * 1024;
const PAIRING_TTL_MS = 5 * 60 * 1000;
const COOKIE_NAME = 'cde_phone';

/** Desktop-only or destructive methods that a paired phone is never allowed to invoke. */
export const PHONE_BLOCKED_METHODS = new Set<string>([
  'chooseFolder',
  'chooseMediaFile',
  'chooseReferenceFile',
  'saveExport',
  'exportCapCutFolder',
  'printHtml',
  'readScreenshot',
  'resetDemo',
  'startPhonePairing',
  'unpairPhone',
  'getPhoneSyncStatus',
  'getAllProviderStatuses',
  'getProviderKeyStatus',
  'saveProviderApiKey',
  'clearProviderApiKey',
  'testProviderConnection',
  'loginProviderCli',
  'cancelProviderCliLogin',
  'getSocialKeyStatus',
  'saveSocialApiKey',
  'clearSocialApiKey',
  'testSocialApiConnection',
]);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

interface PersistedPhoneState {
  sessionToken: string;
  port?: number;
  deviceName?: string;
  pairedAt: string;
}

function constantTimeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function parseCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

function guessDeviceName(userAgent: string | undefined): string {
  const ua = userAgent ?? '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android phone';
  return 'Phone';
}

function isTailscaleIp(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  return parts.length === 4 && parts[0] === 100 && (parts[1] ?? 0) >= 64 && (parts[1] ?? 0) <= 127;
}

/** Detects the Mac's LAN IPv4 address (and Tailscale 100.64.0.0/10 IP if present). */
export function detectLanAddresses(): { lanIp: string; tailscaleIp?: string } {
  const ifaces = networkInterfaces();
  let lanIp: string | undefined;
  let tailscaleIp: string | undefined;

  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const addr of entries) {
      if (addr.internal || addr.family !== 'IPv4') continue;
      if (isTailscaleIp(addr.address)) {
        if (!tailscaleIp) tailscaleIp = addr.address;
      } else if (!lanIp) {
        lanIp = addr.address;
      }
    }
  }
  return { lanIp: lanIp ?? tailscaleIp ?? '127.0.0.1', ...(tailscaleIp ? { tailscaleIp } : {}) };
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolveBody, rejectBody) => {
    let bytes = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        rejectBody(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolveBody({});
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return rejectBody(Object.assign(new Error('JSON body must be an object'), { statusCode: 400 }));
        }
        resolveBody(parsed as Record<string, unknown>);
      } catch {
        rejectBody(Object.assign(new Error('Invalid JSON body'), { statusCode: 400 }));
      }
    });
    req.on('error', rejectBody);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(payload);
}

export interface PhoneCompanionOptions {
  /** Path to persist paired session token (`<userData>/phone.json`), optional in tests. */
  statePath?: string;
  /** Built renderer directory (`out/renderer`) to serve to the phone browser. */
  rendererDir?: string;
  /** Bind host (default `0.0.0.0`; tests can pass `127.0.0.1`). */
  host?: string;
}

export interface PhoneCompanionServer {
  getStatus(): PhoneSyncStatus;
  startPairing(): Promise<PhonePairingInfo>;
  unpair(): Promise<void>;
  getPort(): number | undefined;
  close(): Promise<void>;
}

function loadState(statePath?: string): PersistedPhoneState | null {
  if (!statePath || !existsSync(statePath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(statePath, 'utf8')) as Partial<PersistedPhoneState>;
    if (typeof parsed.sessionToken === 'string' && parsed.sessionToken.length >= 32) {
      return {
        sessionToken: parsed.sessionToken,
        port: typeof parsed.port === 'number' && parsed.port > 0 && parsed.port < 65536 ? parsed.port : undefined,
        deviceName: typeof parsed.deviceName === 'string' ? parsed.deviceName : undefined,
        pairedAt: typeof parsed.pairedAt === 'string' ? parsed.pairedAt : new Date().toISOString(),
      };
    }
  } catch {
    // Ignore corrupt state
  }
  return null;
}

function saveState(statePath: string | undefined, state: PersistedPhoneState) {
  if (!statePath) return;
  mkdirSync(dirname(statePath), { recursive: true });
  writeFileSync(statePath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
  try {
    chmodSync(statePath, 0o600);
  } catch {
    // Best effort on non-POSIX
  }
}

function clearState(statePath?: string) {
  if (!statePath || !existsSync(statePath)) return;
  try {
    unlinkSync(statePath);
  } catch {
    // Ignore
  }
}

/**
 * Opt-in LAN/Tailscale Phone Companion Server.
 * Serves CDE's `/m` mobile PWA, pairs via a 5-minute one-time QR code, and syncs live over SSE.
 */
export function createPhoneCompanion(service: CdeService, opts: PhoneCompanionOptions = {}): PhoneCompanionServer {
  const host = opts.host ?? '0.0.0.0';
  let server: Server | null = null;
  let port: number | undefined;
  let preferredPort: number | undefined;
  let listeningPromise: Promise<number> | null = null;
  let sessionToken: string | null = null;
  let pendingCode: { code: string; expiresAt: number } | null = null;
  let lastSyncTouchMs = 0;
  const sseCleanups = new Set<() => void>();

  function disconnectAllSse() {
    for (const cleanup of [...sseCleanups]) {
      cleanup();
    }
    sseCleanups.clear();
  }

  function isAuthenticated(req: IncomingMessage): boolean {
    if (!sessionToken) return false;
    const auth = req.headers.authorization;
    if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
      const bearer = auth.slice('Bearer '.length).trim();
      if (bearer && constantTimeEqual(bearer, sessionToken)) return true;
    }
    const cookie = parseCookie(req.headers.cookie, COOKIE_NAME);
    return typeof cookie === 'string' && constantTimeEqual(cookie, sessionToken);
  }

  function touchLastSync() {
    const nowMs = Date.now();
    if (nowMs - lastSyncTouchMs < 30_000) return;
    lastSyncTouchMs = nowMs;
    const now = serviceNow(service.store);
    const phone = service.store.read().settings.phone;
    if (phone.paired && phone.lastSync !== now) {
      service.store.write((tx) => {
        tx.db.settings = { ...tx.db.settings, phone: { ...tx.db.settings.phone, lastSync: now } };
      });
    }
  }

  function serveRendererFile(reqPath: string, res: ServerResponse) {
    if (!opts.rendererDir || !existsSync(opts.rendererDir)) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('TheLy phone UI is not built yet. Run npm run build:app.');
      return;
    }
    if (reqPath.includes('\0')) {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Bad request');
      return;
    }

    try {
      const rootReal = realpathSync(opts.rendererDir);
      const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
      const candidate = resolve(rootReal, `.${cleanPath}`);
      if (!candidate.startsWith(rootReal + '/') && candidate !== rootReal) {
        res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      let filePath = candidate;
      if (!existsSync(filePath) || !statSync(filePath).isFile()) {
        // SPA fallback to index.html
        filePath = join(rootReal, 'index.html');
        if (!existsSync(filePath)) {
          res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
          res.end('Not found');
          return;
        }
      }

      const realFile = realpathSync(filePath);
      if (!realFile.startsWith(rootReal + '/') && realFile !== rootReal) {
        res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      const ext = extname(realFile).toLowerCase();
      const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
      if (ext === '.html') {
        const html = readFileSync(realFile, 'utf8').replace(
          '</head>',
          `<link rel="manifest" href="/manifest.webmanifest" /><script>window.__CDE_REMOTE__=true;</script></head>`,
        );
        res.writeHead(200, { 'content-type': mime, 'cache-control': 'no-store' });
        res.end(html);
        return;
      }

      const buf = readFileSync(realFile);
      res.writeHead(200, {
        'content-type': mime,
        'cache-control': cleanPath.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
      res.end(buf);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  }

  async function handleRequest(req: IncomingMessage, res: ServerResponse) {
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://localhost');
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Malformed URL' });
    }

    // PWA manifest
    if (req.method === 'GET' && url.pathname === '/manifest.webmanifest') {
      const studio = service.store.read().settings.studioName || 'TheLy';
      res.writeHead(200, { 'content-type': 'application/manifest+json; charset=utf-8' });
      res.end(
        JSON.stringify({
          name: `${studio} — TheLy`,
          short_name: 'TheLy',
          start_url: '/#/m',
          display: 'standalone',
          background_color: '#fafaf9',
          theme_color: '#18181b',
        }),
      );
      return;
    }

    // One-time QR pairing endpoint
    if ((req.method === 'GET' || req.method === 'POST') && url.pathname === '/pair') {
      const code = url.searchParams.get('code') ?? '';
      if (!pendingCode || Date.now() > pendingCode.expiresAt || !code || !constantTimeEqual(code, pendingCode.code)) {
        res.writeHead(401, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><html><body style="font-family:-apple-system,sans-serif;padding:24px"><h2>Pairing code expired</h2><p>Press Pair phone in TheLy on your Mac to get a fresh QR code.</p></body></html>');
        return;
      }

      pendingCode = null;
      disconnectAllSse();
      sessionToken = randomBytes(32).toString('hex');
      const deviceName = guessDeviceName(req.headers['user-agent']);
      const now = serviceNow(service.store);
      saveState(opts.statePath, { sessionToken, ...(port ? { port } : {}), deviceName, pairedAt: now });
      service.store.write((tx) => {
        tx.db.settings = {
          ...tx.db.settings,
          phone: { paired: true, name: deviceName, lastSync: now },
        };
      });

      const cookie = `${COOKIE_NAME}=${encodeURIComponent(sessionToken)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000`;
      if (req.method === 'POST') {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'set-cookie': cookie, 'cache-control': 'no-store' });
        res.end(JSON.stringify({ ok: true, deviceName, sessionToken }));
      } else {
        res.writeHead(302, { location: '/#/m', 'set-cookie': cookie });
        res.end();
      }
      return;
    }

    // Authenticated API: today
    if (req.method === 'GET' && url.pathname === '/api/today') {
      if (!isAuthenticated(req)) return sendJson(res, 401, { ok: false, error: 'Phone not paired.' });
      touchLastSync();
      return sendJson(res, 200, { ok: true, today: serviceToday(service.store) });
    }

    // Authenticated API: SSE live events
    if (req.method === 'GET' && url.pathname === '/api/events') {
      if (!isAuthenticated(req)) return sendJson(res, 401, { ok: false, error: 'Phone not paired.' });
      touchLastSync();
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
      });
      res.write(': connected\n\n');

      let closed = false;
      const unsub = service.store.subscribe((ev) => {
        if (closed || res.writableEnded) return;
        try {
          res.write(`data: ${JSON.stringify(ev)}\n\n`);
        } catch {
          cleanup();
        }
      });
      const heartbeat = setInterval(() => {
        if (closed || res.writableEnded) return;
        try {
          res.write(': ping\n\n');
        } catch {
          cleanup();
        }
      }, 25_000);

      function cleanup() {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsub();
        sseCleanups.delete(cleanup);
        if (!res.writableEnded) {
          try {
            res.end();
          } catch {
            // Ignore
          }
        }
      }

      sseCleanups.add(cleanup);
      req.on('close', cleanup);
      res.on('close', cleanup);
      return;
    }

    // Authenticated API: typed CdeApi call
    if (req.method === 'POST' && url.pathname === '/api/call') {
      if (!isAuthenticated(req)) return sendJson(res, 401, { ok: false, error: 'Phone not paired.' });
      const contentType = req.headers['content-type']?.toLowerCase() ?? '';
      if (!contentType.startsWith('application/json')) {
        return sendJson(res, 415, { ok: false, error: 'Content-Type must be application/json.' });
      }
      const origin = req.headers.origin;
      if (origin && req.headers.host) {
        try {
          if (new URL(origin).host !== req.headers.host) {
            return sendJson(res, 403, { ok: false, error: 'Cross-origin request rejected.' });
          }
        } catch {
          return sendJson(res, 403, { ok: false, error: 'Invalid origin.' });
        }
      }
      let body: Record<string, unknown>;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        const status = typeof (err as { statusCode?: unknown }).statusCode === 'number' ? (err as { statusCode: number }).statusCode : 400;
        return sendJson(res, status, { ok: false, error: err instanceof Error ? err.message : 'Bad request' });
      }
      const method = typeof body.method === 'string' ? body.method : '';
      const args = Array.isArray(body.args) ? body.args : [];
      if (!isCdeCallMethod(method)) {
        return sendJson(res, 400, { ok: false, error: `Unknown method: ${method}` });
      }
      if (PHONE_BLOCKED_METHODS.has(method)) {
        return sendJson(res, 403, { ok: false, error: `Method "${method}" is only available on your Mac.` });
      }
      touchLastSync();
      const result = await service.dispatch(method, args);
      return sendJson(res, result.ok ? 200 : 400, result);
    }

    // Static phone app assets
    if (req.method === 'GET') {
      serveRendererFile(url.pathname, res);
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Not found' });
  }

  function bindServer(targetPort: number): Promise<Server> {
    return new Promise((resolveListen, rejectListen) => {
      const srv = createServer((req, res) => {
        void handleRequest(req, res).catch(() => {
          if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'Internal server error' });
        });
      });
      srv.once('error', rejectListen);
      srv.listen(targetPort, host, () => resolveListen(srv));
    });
  }

  async function ensureListening(): Promise<number> {
    if (server && port) return port;
    if (listeningPromise) return listeningPromise;

    listeningPromise = (async () => {
      let srv: Server;
      if (preferredPort) {
        try {
          srv = await bindServer(preferredPort);
        } catch {
          srv = await bindServer(0);
        }
      } else {
        srv = await bindServer(0);
      }
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close();
        throw new Error('Failed to bind phone companion server');
      }
      server = srv;
      port = addr.port;
      preferredPort = addr.port;
      if (sessionToken) {
        const current = loadState(opts.statePath);
        if (current && current.port !== port) {
          saveState(opts.statePath, { ...current, port });
        }
      }
      return port;
    })().finally(() => {
      listeningPromise = null;
    });

    return listeningPromise;
  }

  async function stopServer(): Promise<void> {
    disconnectAllSse();
    if (!server) return;
    const s = server;
    server = null;
    port = undefined;
    if (typeof s.closeAllConnections === 'function') s.closeAllConnections();
    await new Promise<void>((resolveClose) => s.close(() => resolveClose()));
  }

  // Restore previously paired session automatically on startup (reusing its saved port for Home Screen PWAs).
  const restored = loadState(opts.statePath);
  if (restored) {
    sessionToken = restored.sessionToken;
    preferredPort = restored.port;
    void ensureListening().catch(() => undefined);
  }

  function getStatus(): PhoneSyncStatus {
    const { lanIp, tailscaleIp } = detectLanAddresses();
    return {
      running: Boolean(server && port),
      paired: Boolean(sessionToken),
      ...(port ? { port, url: `http://${lanIp}:${port}/#/m` } : {}),
      ...(port && tailscaleIp ? { tailscaleUrl: `http://${tailscaleIp}:${port}/#/m` } : {}),
    };
  }

  async function startPairing(): Promise<PhonePairingInfo> {
    const listeningPort = await ensureListening();
    const code = randomBytes(24).toString('hex');
    const expiresAt = Date.now() + PAIRING_TTL_MS;
    pendingCode = { code, expiresAt };

    const { lanIp, tailscaleIp } = detectLanAddresses();
    const url = `http://${lanIp}:${listeningPort}/pair?code=${code}`;
    const tailscaleUrl = tailscaleIp ? `http://${tailscaleIp}:${listeningPort}/pair?code=${code}` : undefined;
    const qrDataUrl = await QRCode.toDataURL(url, { margin: 1, width: 180 });
    return {
      url,
      ...(tailscaleUrl ? { tailscaleUrl } : {}),
      qrDataUrl,
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  async function unpair(): Promise<void> {
    pendingCode = null;
    sessionToken = null;
    clearState(opts.statePath);
    await stopServer();
    service.store.write((tx) => {
      tx.db.settings = {
        ...tx.db.settings,
        phone: { ...tx.db.settings.phone, paired: false },
      };
    });
  }

  return {
    getStatus,
    startPairing,
    unpair,
    getPort: () => port,
    close: stopServer,
  };
}
