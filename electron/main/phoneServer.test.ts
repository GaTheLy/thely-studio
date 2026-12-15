import { afterEach, describe, expect, it } from 'vitest';
import { createPhoneCompanion, type PhoneCompanionServer } from './phoneServer';
import { createCdeService, type CdeService } from './service';

const services: CdeService[] = [];
const companions: PhoneCompanionServer[] = [];

afterEach(async () => {
  while (companions.length > 0) await companions.pop()?.close();
  while (services.length > 0) services.pop()?.close();
});

describe('P4c.1 Phone Companion Server', () => {
  it('pairs via one-time QR code, enforces auth & method allowlist, syncs SQLite, and revokes on unpair', async () => {
    const service = createCdeService({ dbPath: ':memory:', initial: 'empty' });
    services.push(service);
    const phone = createPhoneCompanion(service, { host: '127.0.0.1' });
    companions.push(phone);

    // Off by default until pairing starts
    expect(phone.getStatus().running).toBe(false);
    expect(phone.getStatus().paired).toBe(false);

    const pairing = await phone.startPairing();
    const port = phone.getPort();
    expect(port).toBeGreaterThan(0);
    expect(pairing.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    const code = new URL(pairing.url).searchParams.get('code');
    expect(code).toBeTruthy();

    const base = `http://127.0.0.1:${port}`;

    // Unauthenticated call is rejected with 401
    const unauth = await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ method: 'getSnapshot', args: [] }),
    });
    expect(unauth.status).toBe(401);

    // Exchange one-time code for HttpOnly session cookie + Bearer token (native iOS app)
    const pairRes = await fetch(`${base}/pair?code=${encodeURIComponent(code ?? '')}`, { method: 'POST' });
    expect(pairRes.status).toBe(200);
    const pairJson = (await pairRes.json()) as { ok: boolean; sessionToken?: string };
    expect(pairJson.ok).toBe(true);
    expect(typeof pairJson.sessionToken).toBe('string');
    const setCookie = pairRes.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('cde_phone=');
    expect(setCookie).toContain('HttpOnly');
    const cookieHeader = setCookie.split(';')[0] ?? '';

    // Native iOS Bearer token auth works on /api/today
    const bearerToday = await fetch(`${base}/api/today`, {
      headers: { Authorization: `Bearer ${pairJson.sessionToken ?? ''}` },
    });
    expect(bearerToday.status).toBe(200);

    // Reusing the same one-time code fails with 401
    const replay = await fetch(`${base}/pair?code=${encodeURIComponent(code ?? '')}`, { method: 'POST' });
    expect(replay.status).toBe(401);

    // Phone-blocked methods (resetDemo, readScreenshot) return 403
    const blocked = await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookieHeader },
      body: JSON.stringify({ method: 'resetDemo', args: ['empty'] }),
    });
    expect(blocked.status).toBe(403);

    const blockedShot = await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookieHeader },
      body: JSON.stringify({ method: 'readScreenshot', args: ['piece-1'] }),
    });
    expect(blockedShot.status).toBe(403);

    // Non-JSON Content-Type rejected (cross-port CSRF guard)
    const badCt = await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain', cookie: cookieHeader },
      body: JSON.stringify({ method: 'getSnapshot', args: [] }),
    });
    expect(badCt.status).toBe(415);

    // Allowed method (createIdea) writes directly into Mac SQLite
    const created = await fetch(`${base}/api/call`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookieHeader },
      body: JSON.stringify({ method: 'createIdea', args: [{ title: 'Captured on phone', fromPhone: true }] }),
    });
    expect(created.status).toBe(200);
    const createdJson = (await created.json()) as { ok: boolean; value: string };
    expect(createdJson.ok).toBe(true);
    expect(service.store.read().ideas[createdJson.value]?.title).toBe('Captured on phone');
    expect(service.store.read().settings.phone.paired).toBe(true);

    // Unpair revokes session and stops server
    await phone.unpair();
    expect(phone.getStatus().running).toBe(false);
    expect(phone.getStatus().paired).toBe(false);
    expect(service.store.read().settings.phone.paired).toBe(false);
  });
});
