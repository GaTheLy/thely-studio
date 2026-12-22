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
  let hadOpen = false;

  const emitAll = (ev: DbEvent) => {
    for (const fn of listeners) fn(ev);
  };

  function refreshToday() {
    void fetch(`${baseUrl}/api/today`, { credentials: 'include' })
      .then((r) => (r.ok ? (r.json() as Promise<{ ok?: boolean; today?: string }>) : null))
      .then((json) => {
        if (json?.ok && typeof json.today === 'string' && json.today !== cachedToday) {
          cachedToday = json.today;
          emitAll({ type: 'changed' });
        }
      })
      .catch(() => undefined);
  }

  refreshToday();

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        refreshToday();
        if (listeners.size > 0) {
          ensureEventSource();
          emitAll({ type: 'changed' });
        }
      }
    });
  }

  function ensureEventSource() {
    if (es || typeof EventSource === 'undefined') return;
    const source = new EventSource(`${baseUrl}/api/events`, { withCredentials: true });
    es = source;
    source.onopen = () => {
      if (hadOpen) {
        refreshToday();
        emitAll({ type: 'changed' });
      }
      hadOpen = true;
    };
    source.onmessage = (msg) => {
      try {
        emitAll(JSON.parse(msg.data) as DbEvent);
      } catch {
        // Ignore malformed event
      }
    };
    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED && es === source) {
        es = null;
      }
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
      throw new Error('This phone is no longer paired. Scan a fresh QR code in TheLy on your Mac.');
    }
    let json: { ok?: boolean; value?: unknown; error?: string } | null = null;
    try {
      json = (await res.json()) as { ok?: boolean; value?: unknown; error?: string };
    } catch {
      // Non-JSON error body
    }
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error ?? `Request failed (${res.status}).`);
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
