import type { ResearchCheckResult } from '../../../src/api/types';
import { newId, type Store } from '../../../src/api/mock/store';
import { serviceNow, serviceToday } from '../clock';
import {
  discoverFeedUrl,
  parseHnJson,
  parseRedditJson,
  parseRssOrAtom,
  resolveSourceTarget,
  type FeedItem,
} from './feeds';

const DEFAULT_TIMEOUT_MS = 8_000;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const MAX_NEW_PER_SOURCE = 5;

async function fetchTextSafe(url: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<{ text: string; contentType: string }> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ac.signal,
      headers: {
        'user-agent': 'CDE-Desktop/0.1 (Content Development Environment)',
        accept: 'application/rss+xml, application/atom+xml, application/json, text/xml, text/html;q=0.8, */*;q=0.5',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const contentType = res.headers.get('content-type') ?? '';
    const reader = res.body?.getReader();
    if (!reader) return { text: await res.text(), contentType };

    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    const text = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
    return { text, contentType };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSourceItems(source: string, topicName: string, timeoutMs: number): Promise<FeedItem[]> {
  const target = resolveSourceTarget(source, topicName);
  if (!target) return [];

  const { text } = await fetchTextSafe(target.url, timeoutMs);

  if (target.kind === 'reddit') {
    return parseRedditJson(JSON.parse(text) as unknown, target.label);
  }
  if (target.kind === 'hn') {
    return parseHnJson(JSON.parse(text) as unknown);
  }

  // Feed or website with RSS/Atom autodiscovery
  const looksLikeFeed = /<(rss|feed|rdf:RDF)\b/i.test(text);
  if (looksLikeFeed) {
    return parseRssOrAtom(text, target.label, target.url);
  }
  if (target.discoverable) {
    const discovered = discoverFeedUrl(text, target.url);
    if (discovered) {
      const feedRes = await fetchTextSafe(discovered, timeoutMs);
      return parseRssOrAtom(feedRes.text, target.label, discovered);
    }
  }
  return [];
}

const normUrl = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();
const normTitle = (topicId: string, t: string) => `${topicId}:${t.trim().toLowerCase()}`;

/**
 * Checks all research topics' sources over HTTP (zero AI tokens), deduplicates against
 * existing Finds, and writes any new finds + topic counts atomically into SQLite.
 */
export async function checkTopicsNow(
  store: Store,
  opts: { timeoutMs?: number } = {},
): Promise<ResearchCheckResult> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const db = store.read();
  const topics = Object.values(db.topics);
  if (topics.length === 0) {
    return { added: 0, checkedTopics: 0, errors: [] };
  }

  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  for (const f of Object.values(db.finds)) {
    if (f.url) seenUrls.add(normUrl(f.url));
    if (f.topicId) seenTitles.add(normTitle(f.topicId, f.title));
  }

  const pendingFinds: { topicId: string; item: FeedItem }[] = [];
  const errors: string[] = [];

  for (const topic of topics) {
    const sources = topic.sources.filter((s) => s.trim().length > 0);
    const settled = await Promise.allSettled(
      sources.map(async (source) => {
        const items = await fetchSourceItems(source, topic.name, timeoutMs);
        return { source, items };
      }),
    );

    for (const res of settled) {
      if (res.status === 'rejected') {
        const msg = res.reason instanceof Error ? res.reason.message : String(res.reason);
        errors.push(`${topic.name}: ${msg}`);
        continue;
      }
      let addedForSource = 0;
      for (const item of res.value.items) {
        if (addedForSource >= MAX_NEW_PER_SOURCE) break;
        const uKey = item.url ? normUrl(item.url) : undefined;
        const tKey = normTitle(topic.id, item.title);
        if ((uKey && seenUrls.has(uKey)) || seenTitles.has(tKey)) continue;
        if (uKey) seenUrls.add(uKey);
        seenTitles.add(tKey);
        pendingFinds.push({ topicId: topic.id, item });
        addedForSource++;
      }
    }
  }

  const now = serviceNow(store);
  const today = serviceToday(store);

  store.write((tx) => {
    for (const { topicId, item } of pendingFinds) {
      const id = newId('find');
      tx.put('finds', id, {
        id,
        kind: 'find',
        topicId,
        source: item.source,
        title: item.title,
        why: item.why,
        ...(item.url ? { url: item.url } : {}),
        savedAt: now,
      });
    }

    // Recompute accurate newToday counts and stamp lastCheckedAt on every topic.
    for (const topic of topics) {
      if (!tx.get('topics', topic.id)) continue;
      const newToday = Object.values(tx.db.finds).filter(
        (f) => f.kind === 'find' && f.topicId === topic.id && f.savedAt.startsWith(today),
      ).length;
      tx.update('topics', topic.id, { newToday, lastCheckedAt: now });
    }

    tx.db.meta = { ...tx.db.meta, lastResearchCheck: now };
  });

  return {
    added: pendingFinds.length,
    checkedTopics: topics.length,
    errors,
  };
}

/**
 * Runs one automatic morning research check per calendar day when CDE is open
 * on a real creator workspace (skipped when Mira's demo data is loaded).
 */
export function startMorningResearchScheduler(store: Store): { close(): void } {
  let running = false;

  const maybeRun = () => {
    if (running) return;
    const db = store.read();
    if (db.meta.demoClock) return;
    const hasSources = Object.values(db.topics).some((t) => t.sources.length > 0);
    if (!hasSources) return;
    const today = serviceToday(store);
    if (db.meta.lastResearchCheck?.startsWith(today)) return;

    running = true;
    void checkTopicsNow(store)
      .catch(() => {
        // Silent background retry on next tick if offline
      })
      .finally(() => {
        running = false;
      });
  };

  const bootTimer = setTimeout(maybeRun, 5_000);
  const hourly = setInterval(maybeRun, 60 * 60 * 1000);

  return {
    close() {
      clearTimeout(bootTimer);
      clearInterval(hourly);
    },
  };
}
