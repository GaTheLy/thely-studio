export interface FeedItem {
  title: string;
  url?: string;
  source: string;
  why: string;
  publishedAt?: string;
}

export type SourceTarget =
  | { kind: 'reddit'; url: string; label: string }
  | { kind: 'hn'; url: string; label: string }
  | { kind: 'youtube-channel'; url: string; label: string }
  | { kind: 'feed'; url: string; label: string; discoverable?: boolean };

function googleNewsLocaleParams(language?: string): string {
  return language?.toLowerCase().startsWith('id')
    ? 'hl=id&gl=ID&ceid=ID:id'
    : 'hl=en-US&gl=US&ceid=US:en';
}

const MAX_TITLE = 180;
const MAX_WHY = 280;

export function decodeEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;|&#160;|&#x0*a0;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/gi, '&');
}

export function stripHtml(input: string): string {
  const withoutTags = decodeEntities(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(withoutTags)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function clipText(input: string, max: number): string {
  const clean = stripHtml(input);
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h === '0:0:0:0:0:0:0:1' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
  const ipv4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

export function safeHttpUrl(raw: string | undefined, base?: string, opts: { allowPrivateHosts?: boolean } = {}): string | undefined {
  if (!raw) return undefined;
  try {
    const u = base ? new URL(raw.trim(), base) : new URL(raw.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined;
    if (!opts.allowPrivateHosts && isPrivateOrLocalHost(u.hostname)) return undefined;
    return u.toString();
  } catch {
    return undefined;
  }
}

/**
 * Resolves a creator's plain-English source string (e.g. "r/Breadit", "Hacker News",
 * "Google News: sourdough", or a blog/RSS URL) into a concrete feed target.
 */
export function resolveSourceTarget(
  rawSource: string,
  topicName = '',
  opts: { allowPrivateHosts?: boolean; language?: string } = {},
): SourceTarget | null {
  const s = rawSource.trim();
  if (!s) return null;

  // YouTube channel ID URL -> native public Atom feed (zero API key)
  const ytChannelId = /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/channel\/(UC[A-Za-z0-9_-]{10,})/i.exec(s);
  if (ytChannelId?.[1]) {
    const cid = ytChannelId[1];
    return {
      kind: 'feed',
      url: `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cid)}`,
      label: `YouTube (${cid.slice(0, 10)})`,
    };
  }

  // YouTube @handle URL or bare @handle -> resolve channel_id from channel page, then fetch Atom feed
  const ytHandle = /^(?:(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/)?@([A-Za-z0-9._-]{2,})\/?$/i.exec(s);
  if (ytHandle?.[1]) {
    const handle = ytHandle[1];
    return {
      kind: 'youtube-channel',
      url: `https://www.youtube.com/@${encodeURIComponent(handle)}`,
      label: `@${handle}`,
    };
  }

  // Reddit shorthand: r/Subreddit or reddit.com/r/Subreddit
  const sub = /^(?:https?:\/\/(?:www\.|old\.)?reddit\.com\/)?r\/([A-Za-z0-9_]+)/i.exec(s);
  if (sub?.[1]) {
    const name = sub[1];
    return {
      kind: 'reddit',
      url: `https://www.reddit.com/r/${encodeURIComponent(name)}/hot.json?limit=10`,
      label: `r/${name}`,
    };
  }

  // Hacker News
  if (/^hacker\s*news$/i.test(s) || /^https?:\/\/news\.ycombinator\.com\/?$/i.test(s)) {
    const q = topicName.trim();
    const url = q
      ? `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=10`
      : 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=10';
    return { kind: 'hn', url, label: 'Hacker News' };
  }

  // Google News: <query>
  const gnews = /^google\s+news\s*:\s*(.+)$/i.exec(s);
  if (gnews?.[1]) {
    const q = gnews[1].trim();
    return {
      kind: 'feed',
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&${googleNewsLocaleParams(opts.language)}`,
      label: `Google News: ${q}`,
    };
  }

  // Direct http(s) URL (RSS/Atom feed or website with <link rel="alternate">)
  const direct = safeHttpUrl(s, undefined, opts);
  if (direct) {
    let label = s;
    try {
      label = new URL(direct).hostname.replace(/^www\./, '');
    } catch {
      // keep raw
    }
    return { kind: 'feed', url: direct, label, discoverable: true };
  }

  // Plain source name (e.g. "The Verge", "Wirecutter", `"sourdough" on YouTube`) -> Google News RSS query
  const cleaned = s.replace(/\s+on\s+youtube$/i, '').replace(/^["']|["']$/g, '').trim();
  const query = topicName.trim() && !cleaned.toLowerCase().includes(topicName.trim().toLowerCase())
    ? `${cleaned} ${topicName.trim()}`
    : cleaned;
  return {
    kind: 'feed',
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&${googleNewsLocaleParams(opts.language)}`,
    label: s,
  };
}

/** Extracts a YouTube UC... channel_id from a channel HTML page so we can read its public Atom RSS feed. */
export function extractYouTubeChannelId(html: string): string | undefined {
  const patterns = [
    /feeds\/videos\.xml\?channel_id=(UC[A-Za-z0-9_-]{10,})/i,
    /<link\b[^>]*rel=["']canonical["'][^>]*href=["']https?:\/\/(?:www\.)?youtube\.com\/channel\/(UC[A-Za-z0-9_-]{10,})["']/i,
    /"externalId"\s*:\s*"(UC[A-Za-z0-9_-]{10,})"/,
    /"channelId"\s*:\s*"(UC[A-Za-z0-9_-]{10,})"/,
  ];
  for (const re of patterns) {
    const m = re.exec(html);
    if (m?.[1]) return m[1];
  }
  return undefined;
}

/** Finds an RSS/Atom <link rel="alternate" ...> URL inside an HTML page. */
export function discoverFeedUrl(html: string, baseUrl: string, opts: { allowPrivateHosts?: boolean } = {}): string | undefined {
  const linkRe = /<link\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = linkRe.exec(html)) !== null) {
    const tag = match[0];
    if (!/\brel\s*=\s*["']?alternate["']?/i.test(tag)) continue;
    if (!/\btype\s*=\s*["']application\/(rss|atom)\+xml["']/i.test(tag)) continue;
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    const resolved = safeHttpUrl(href, baseUrl, opts);
    if (resolved) return resolved;
  }
  return undefined;
}

function tagText(xml: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  return re.exec(xml)?.[1] ?? '';
}

/** Parses RSS 2.0 (<item>) or Atom (<entry>) XML into sanitized FeedItems. */
export function parseRssOrAtom(xml: string, sourceLabel: string, baseUrl?: string): FeedItem[] {
  const items: FeedItem[] = [];
  const isAtom = /<feed\b/i.test(xml) && /<entry\b/i.test(xml);
  const blockRe = isAtom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi;
  let match: RegExpExecArray | null;

  while ((match = blockRe.exec(xml)) !== null) {
    const block = match[0];
    const title = clipText(tagText(block, 'title'), MAX_TITLE);
    if (!title) continue;

    let rawLink: string;
    if (isAtom) {
      const linkTag = /<link\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/i.exec(block);
      const ytVideoId = decodeEntities(tagText(block, 'yt:videoId')).trim();
      rawLink = linkTag?.[1] ?? (ytVideoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(ytVideoId)}` : '');
    } else {
      rawLink = decodeEntities(tagText(block, 'link')).trim();
    }
    const url = safeHttpUrl(rawLink, baseUrl);

    const desc = clipText(
      tagText(block, isAtom ? 'summary' : 'description') || tagText(block, 'media:description') || tagText(block, 'content'),
      MAX_WHY,
    );
    const pub = decodeEntities(tagText(block, isAtom ? 'updated' : 'pubDate') || tagText(block, 'published')).trim();

    items.push({
      title,
      ...(url ? { url } : {}),
      source: sourceLabel,
      why: desc || `New on ${sourceLabel}`,
      ...(pub ? { publishedAt: pub } : {}),
    });
    if (items.length >= 10) break;
  }

  return items;
}

/** Parses Reddit's public /r/<sub>/hot.json response with real upvote & comment counts (Rule 10). */
export function parseRedditJson(raw: unknown, sourceLabel: string): FeedItem[] {
  const children = (raw as { data?: { children?: unknown[] } })?.data?.children;
  if (!Array.isArray(children)) return [];

  const items: FeedItem[] = [];
  for (const c of children) {
    const d = (c as { data?: Record<string, unknown> })?.data;
    if (!d || d.stickied === true) continue;
    const title = typeof d.title === 'string' ? clipText(d.title, MAX_TITLE) : '';
    if (!title) continue;
    const permalink = typeof d.permalink === 'string' ? `https://www.reddit.com${d.permalink}` : undefined;
    const url = safeHttpUrl(permalink) ?? safeHttpUrl(typeof d.url === 'string' ? d.url : undefined);
    const ups = typeof d.ups === 'number' && Number.isFinite(d.ups) ? d.ups : 0;
    const comments = typeof d.num_comments === 'number' && Number.isFinite(d.num_comments) ? d.num_comments : 0;
    items.push({
      title,
      ...(url ? { url } : {}),
      source: sourceLabel,
      why: `${ups} upvotes, ${comments} comments on ${sourceLabel}`,
    });
    if (items.length >= 10) break;
  }
  return items;
}

/** Parses Hacker News Algolia API JSON with real points & comment counts (Rule 10). */
export function parseHnJson(raw: unknown): FeedItem[] {
  const hits = (raw as { hits?: unknown[] })?.hits;
  if (!Array.isArray(hits)) return [];

  const items: FeedItem[] = [];
  for (const h of hits) {
    const d = h as Record<string, unknown>;
    const title = typeof d.title === 'string' ? clipText(d.title, MAX_TITLE) : '';
    if (!title) continue;
    const objectId = typeof d.objectID === 'string' ? d.objectID : '';
    const url = safeHttpUrl(typeof d.url === 'string' ? d.url : undefined) ??
      (objectId ? `https://news.ycombinator.com/item?id=${encodeURIComponent(objectId)}` : undefined);
    const pts = typeof d.points === 'number' && Number.isFinite(d.points) ? d.points : 0;
    const comments = typeof d.num_comments === 'number' && Number.isFinite(d.num_comments) ? d.num_comments : 0;
    items.push({
      title,
      ...(url ? { url } : {}),
      source: 'Hacker News',
      why: `${pts} points, ${comments} comments on Hacker News`,
    });
    if (items.length >= 10) break;
  }
  return items;
}
