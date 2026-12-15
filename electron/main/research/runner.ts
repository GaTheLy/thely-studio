import type { ResearchCheckResult } from '../../../src/api/types';
import { addDays } from '../../../src/domain/dates';
import { newId, type Store } from '../../../src/api/mock/store';
import { serviceNow, serviceToday } from '../clock';
import {
  discoverFeedUrl,
  extractYouTubeChannelId,
  parseHnJson,
  parseRedditJson,
  parseRssOrAtom,
  resolveSourceTarget,
  safeHttpUrl,
  type FeedItem,
} from './feeds';

const DEFAULT_TIMEOUT_MS = 8_000;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const MAX_NEW_PER_SOURCE = 5;
const MAX_REDIRECTS = 3;

const inFlight = new WeakMap<Store, Promise<ResearchCheckResult>>();

async function fetchTextSafe(
  initialUrl: string,
  opts: { timeoutMs: number; allowPrivateHosts?: boolean },
): Promise<{ text: string; contentType: string; finalUrl: string }> {
  let currentUrl = safeHttpUrl(initialUrl, undefined, { allowPrivateHosts: opts.allowPrivateHosts });
  if (!currentUrl) throw new Error('Blocked non-public URL.');

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), opts.timeoutMs);
  try {
    let res: Response | undefined;
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      res = await fetch(currentUrl, {
        signal: ac.signal,
        redirect: 'manual',
        headers: {
          'user-agent': 'CDE-Desktop/0.1 (Content Development Environment)',
          accept: 'application/rss+xml, application/atom+xml, application/json, text/xml, text/html;q=0.8, */*;q=0.5',
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc || redirects === MAX_REDIRECTS) throw new Error('Too many redirects.');
        const nextUrl = safeHttpUrl(loc, currentUrl, { allowPrivateHosts: opts.allowPrivateHosts });
        if (!nextUrl) throw new Error('Blocked redirect to non-public URL.');
        currentUrl = nextUrl;
        continue;
      }
      break;
    }

    if (!res || !res.ok) throw new Error(`HTTP ${res?.status ?? 'error'}`);
    const contentType = res.headers.get('content-type') ?? '';
    const reader = res.body?.getReader();
    if (!reader) return { text: await res.text(), contentType, finalUrl: currentUrl };

    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (total + value.byteLength > MAX_RESPONSE_BYTES) {
        const remaining = MAX_RESPONSE_BYTES - total;
        if (remaining > 0) chunks.push(value.subarray(0, remaining));
        await reader.cancel();
        break;
      }
      total += value.byteLength;
      chunks.push(value);
    }
    const text = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
    return { text, contentType, finalUrl: currentUrl };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSourceItems(
  source: string,
  topicName: string,
  opts: { timeoutMs: number; allowPrivateHosts?: boolean; language?: string },
): Promise<FeedItem[]> {
  const target = resolveSourceTarget(source, topicName, {
    allowPrivateHosts: opts.allowPrivateHosts,
    language: opts.language,
  });
  if (!target) return [];

  const { text, finalUrl } = await fetchTextSafe(target.url, opts);

  if (target.kind === 'reddit') {
    return parseRedditJson(JSON.parse(text) as unknown, target.label);
  }
  if (target.kind === 'hn') {
    return parseHnJson(JSON.parse(text) as unknown);
  }
  if (target.kind === 'youtube-channel') {
    const channelId = extractYouTubeChannelId(text);
    if (!channelId) return [];
    const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
    const feedRes = await fetchTextSafe(feedUrl, opts);
    return parseRssOrAtom(feedRes.text, target.label, feedRes.finalUrl);
  }

  const looksLikeFeed = /<(rss|feed|rdf:RDF)\b/i.test(text);
  if (looksLikeFeed) {
    return parseRssOrAtom(text, target.label, finalUrl);
  }
  if (target.discoverable) {
    const discovered = discoverFeedUrl(text, finalUrl, { allowPrivateHosts: opts.allowPrivateHosts });
    if (discovered) {
      const feedRes = await fetchTextSafe(discovered, opts);
      return parseRssOrAtom(feedRes.text, target.label, feedRes.finalUrl);
    }
  }
  return [];
}

const normUrl = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();
const normTitle = (topicId: string, t: string) => `${topicId}:${t.trim().toLowerCase()}`;

/**
 * Checks all research topics' sources over HTTP (zero AI tokens), coalesces concurrent runs,
 * deduplicates against existing Finds, and writes new finds + topic counts atomically into SQLite.
 */
export function checkTopicsNow(
  store: Store,
  opts: { timeoutMs?: number; allowPrivateHosts?: boolean } = {},
): Promise<ResearchCheckResult> {
  const existing = inFlight.get(store);
  if (existing) return existing;

  const promise = runCheck(store, opts).finally(() => {
    if (inFlight.get(store) === promise) inFlight.delete(store);
  });
  inFlight.set(store, promise);
  return promise;
}

async function runCheck(
  store: Store,
  opts: { timeoutMs?: number; allowPrivateHosts?: boolean },
): Promise<ResearchCheckResult> {
  const db = store.read();
  const fetchOpts = {
    timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    allowPrivateHosts: opts.allowPrivateHosts,
    language: db.settings.voice.language,
  };
  const topics = Object.values(db.topics);
  if (topics.length === 0) {
    return { added: 0, checkedTopics: 0, errors: [] };
  }

  const pendingFinds: { topicId: string; item: FeedItem }[] = [];
  const succeededTopics = new Set<string>();
  const errors: string[] = [];
  let anySourceSucceeded = false;

  for (const topic of topics) {
    const explicit = topic.sources.filter((s) => s.trim().length > 0);
    const sources = explicit.length > 0 ? explicit : (topic.name.trim() ? [topic.name.trim()] : []);
    if (sources.length === 0) continue;

    const settled = await Promise.allSettled(
      sources.map(async (source) => {
        const items = await fetchSourceItems(source, topic.name, fetchOpts);
        return { source, items };
      }),
    );

    let topicOk = false;
    for (const res of settled) {
      if (res.status === 'rejected') {
        const msg = res.reason instanceof Error ? res.reason.message : String(res.reason);
        errors.push(`${topic.name}: ${msg}`);
        continue;
      }
      topicOk = true;
      anySourceSucceeded = true;
      for (const item of res.value.items.slice(0, MAX_NEW_PER_SOURCE)) {
        pendingFinds.push({ topicId: topic.id, item });
      }
    }
    if (topicOk) succeededTopics.add(topic.id);
  }

  const now = serviceNow(store);
  const today = serviceToday(store);
  let added = 0;

  if (anySourceSucceeded || succeededTopics.size > 0) {
    store.write((tx) => {
      // Re-read current finds inside the transaction so concurrent edits never cause duplicates.
      const seenUrls = new Set<string>();
      const seenTitles = new Set<string>();
      for (const f of Object.values(tx.db.finds)) {
        if (f.url) seenUrls.add(normUrl(f.url));
        if (f.topicId) seenTitles.add(normTitle(f.topicId, f.title));
      }

      for (const { topicId, item } of pendingFinds) {
        if (!tx.get('topics', topicId)) continue;
        const uKey = item.url ? normUrl(item.url) : undefined;
        const tKey = normTitle(topicId, item.title);
        if ((uKey && seenUrls.has(uKey)) || seenTitles.has(tKey)) continue;
        if (uKey) seenUrls.add(uKey);
        seenTitles.add(tKey);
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
        added++;
      }

      for (const topicId of succeededTopics) {
        if (!tx.get('topics', topicId)) continue;
        const newToday = Object.values(tx.db.finds).filter(
          (f) => f.kind === 'find' && f.topicId === topicId && f.savedAt.startsWith(today),
        ).length;
        tx.update('topics', topicId, { newToday, lastCheckedAt: now });
      }

      if (anySourceSucceeded) {
        tx.db.meta = { ...tx.db.meta, lastResearchCheck: now };
        // Auto-prune unused finds older than 7 days so Finds never piles up.
        const cutoff = addDays(today, -7);
        const used = new Set([
          ...Object.values(tx.db.ideas).flatMap((i) => i.findIds),
          ...Object.values(tx.db.pieces).flatMap((p) => p.findIds),
        ]);
        for (const f of Object.values(tx.db.finds)) {
          if (f.kind === 'find' && !used.has(f.id) && f.savedAt.slice(0, 10) < cutoff) {
            tx.remove('finds', f.id);
          }
        }
      }
    });
  }

  return {
    added,
    checkedTopics: succeededTopics.size,
    errors,
  };
}

/**
 * Runs one automatic morning research check per calendar day when CDE is open
 * on a real creator workspace (skipped when Mira's demo data is loaded).
 */
export function startMorningResearchScheduler(store: Store): { close(): void } {
  const maybeRun = () => {
    const db = store.read();
    if (db.meta.demoClock) return;
    const hasSources = Object.values(db.topics).some((t) => t.sources.length > 0);
    if (!hasSources) return;
    const today = serviceToday(store);
    if (db.meta.lastResearchCheck?.startsWith(today)) return;

    void checkTopicsNow(store).catch(() => {
      // Silent background retry on next hourly tick if offline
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
