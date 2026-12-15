import type { ISODate } from '../domain/types';
import { CDE_CALL_METHODS, type CdeCallMethod } from './bridge';
import type { CdeApi, DbEvent } from './types';

function localToday(): ISODate {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Remote HTTP + SSE implementation of CdeApi used when CDE's `/m` mobile screens
 * are opened on a paired phone browser served by the Mac app's Phone Companion server.
 */
export function createRemoteApi(baseUrl = ''): CdeApi {
  let cachedToday: ISODate = localToday();
  const listeners = new Set<(ev: DbEvent) => void>();
  let es: EventSource | null = null;

  // Fetch Mac's authoritative today date in the background.
  void fetch(`${baseUrl}/api/today`, { credentials: 'include' })
    .then((r) => (r.ok ? (r.json() as Promise<{ ok?: boolean; today?: string }>) : null))
    .then((json) => {
      if (json?.ok && typeof json.today === 'string') {
        cachedToday = json.today;
      }
    })
    .catch(() => undefined);

  function ensureEventSource() {
    if (es || typeof EventSource === 'undefined') return;
    es = new EventSource(`${baseUrl}/api/events`, { withCredentials: true });
    es.onmessage = (msg) => {
      try {
        const ev = JSON.parse(msg.data) as DbEvent;
        for (const fn of listeners) fn(ev);
      } catch {
        // Ignore malformed event
      }
    };
    es.onerror = () => {
      // Browser EventSource reconnects automatically when Mac wakes up
    };
  }

  async function callRemote(method: CdeCallMethod, args: unknown[]): Promise<unknown> {
    const res = await fetch(`${baseUrl}/api/call`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ method, args }),
    });
    if (res.status === 401) {
      throw new Error('This phone is no longer paired. Scan a fresh QR code in CDE on your Mac.');
    }
    const json = (await res.json()) as { ok: boolean; value?: unknown; error?: string };
    if (!res.ok || !json.ok) {
      throw new Error(json.error ?? `Request failed (${res.status}).`);
    }
    return json.value;
  }

  const methods: Record<string, unknown> = {
    today: () => cachedToday,
    subscribe: (listener: (ev: DbEvent) => void) => {
      listeners.add(listener);
      ensureEventSource();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && es) {
          es.close();
          es = null;
        }
      };
    },
  };

  for (const method of CDE_CALL_METHODS) {
    methods[method] = (...args: unknown[]) => callRemote(method, args);
  }

  return methods as unknown as CdeApi;
}
