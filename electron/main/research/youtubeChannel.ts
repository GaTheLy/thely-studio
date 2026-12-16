import { decodeEntities, safeHttpUrl } from './feeds';

export interface YouTubeChannelVideo {
  videoId: string;
  title: string;
  url: string;
  publishedAt?: string;
  views?: number;
  likes?: number;
  description?: string;
  isShort: boolean;
}

export interface YouTubeChannelResult {
  ok: boolean;
  channelId?: string;
  channelName?: string;
  handle?: string;
  channelUrl: string;
  videos: YouTubeChannelVideo[];
  error?: string;
}

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 12_000;

export function parseYouTubeChannelUrl(raw: string): {
  kind: 'channel-id' | 'handle' | 'custom';
  value: string;
  canonicalUrl: string;
} | null {
  const safe = safeHttpUrl(raw);
  if (!safe) return null;
  let u: URL;
  try {
    u = new URL(safe);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
  if (host !== 'youtube.com') return null;

  const path = u.pathname.replace(/\/+$/, '');
  const cid = /^\/channel\/(UC[A-Za-z0-9_-]{10,})(?:\/.*)?$/i.exec(path);
  if (cid?.[1]) {
    return {
      kind: 'channel-id',
      value: cid[1],
      canonicalUrl: `https://www.youtube.com/channel/${cid[1]}`,
    };
  }

  const handle = /^\/@([A-Za-z0-9._-]{2,})(?:\/(?:videos|shorts|featured|streams|playlists))?$/i.exec(path);
  if (handle?.[1]) {
    return {
      kind: 'handle',
      value: handle[1],
      canonicalUrl: `https://www.youtube.com/@${handle[1]}`,
    };
  }

  const custom = /^\/(?:c|user)\/([A-Za-z0-9._-]{2,})(?:\/.*)?$/i.exec(path);
  if (custom?.[1]) {
    return {
      kind: 'custom',
      value: custom[1],
      canonicalUrl: `https://www.youtube.com${path}`,
    };
  }

  return null;
}

export function extractChannelIdFromHtml(html: string): string | undefined {
  const patterns = [
    /"externalId"\s*:\s*"(UC[A-Za-z0-9_-]{10,})"/,
    /youtube\.com\/feeds\/videos\.xml\?channel_id=(UC[A-Za-z0-9_-]{10,})/,
    /rel="canonical"\s+href="https:\/\/www\.youtube\.com\/channel\/(UC[A-Za-z0-9_-]{10,})"/,
    /"browseId"\s*:\s*"(UC[A-Za-z0-9_-]{10,})"/,
  ];
  for (const re of patterns) {
    const m = re.exec(html);
    if (m?.[1]) return m[1];
  }
  return undefined;
}

export function parseYouTubeAtomFeed(xml: string): {
  channelName?: string;
  videos: YouTubeChannelVideo[];
} {
  const authorBlock = /<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/i.exec(xml);
  const feedTitle = /<feed[\s\S]*?<title>([\s\S]*?)<\/title>/i.exec(xml);
  const channelName = decodeEntities((authorBlock?.[1] ?? feedTitle?.[1] ?? '').trim()) || undefined;

  const videos: YouTubeChannelVideo[] = [];
  const entries = xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gi);

  for (const match of entries) {
    const body = match[1] ?? '';
    const videoId = /<yt:videoId>([^<]+)<\/yt:videoId>/i.exec(body)?.[1]?.trim();
    const rawTitle = /<title>([\s\S]*?)<\/title>/i.exec(body)?.[1]?.trim();
    if (!videoId || !rawTitle) continue;

    const title = decodeEntities(rawTitle);
    const linkMatch = /<link[^>]+rel="alternate"[^>]+href="([^"]+)"/i.exec(body);
    const url = linkMatch?.[1] ?? `https://www.youtube.com/watch?v=${videoId}`;
    const publishedAt = /<published>([^<]+)<\/published>/i.exec(body)?.[1]?.trim();

    const viewsRaw = /<media:statistics[^>]+views="(\d+)"/i.exec(body)?.[1];
    const views = viewsRaw !== undefined ? Number(viewsRaw) : undefined;

    const likesRaw = /<media:starRating[^>]+count="(\d+)"/i.exec(body)?.[1];
    const likes = likesRaw !== undefined ? Number(likesRaw) : undefined;

    const descRaw = /<media:description>([\s\S]*?)<\/media:description>/i.exec(body)?.[1]?.trim();
    const description = descRaw ? decodeEntities(descRaw).slice(0, 300) : undefined;

    const isShort = /\/shorts\//i.test(url) || /#shorts?\b/i.test(title);

    videos.push({
      videoId,
      title,
      url,
      publishedAt,
      views: views !== undefined && Number.isFinite(views) ? views : undefined,
      likes: likes !== undefined && Number.isFinite(likes) ? likes : undefined,
      description,
      isShort,
    });
  }

  return { channelName, videos };
}

export async function fetchYouTubeChannelFeed(
  rawUrl: string,
  fetchFn: typeof fetch = fetch,
): Promise<YouTubeChannelResult> {
  const parsed = parseYouTubeChannelUrl(rawUrl);
  if (!parsed) {
    return {
      ok: false,
      channelUrl: rawUrl,
      videos: [],
      error: 'Not a recognized YouTube channel URL (use youtube.com/@handle or youtube.com/channel/UC...).',
    };
  }

  let channelId: string | undefined = parsed.kind === 'channel-id' ? parsed.value : undefined;
  const handle = parsed.kind === 'handle' ? parsed.value : undefined;

  if (!channelId) {
    try {
      const res = await fetchFn(parsed.canonicalUrl, {
        headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) {
        return {
          ok: false,
          handle,
          channelUrl: parsed.canonicalUrl,
          videos: [],
          error: `Could not open YouTube channel page (HTTP ${res.status}).`,
        };
      }
      const html = await res.text();
      channelId = extractChannelIdFromHtml(html);
    } catch (err) {
      return {
        ok: false,
        handle,
        channelUrl: parsed.canonicalUrl,
        videos: [],
        error: `Failed to resolve YouTube channel ID: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (!channelId) {
    return {
      ok: false,
      handle,
      channelUrl: parsed.canonicalUrl,
      videos: [],
      error: 'Could not find a YouTube channel ID on that page.',
    };
  }

  const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  try {
    const res = await fetchFn(feedUrl, {
      headers: { 'user-agent': UA },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      return {
        ok: false,
        channelId,
        handle,
        channelUrl: parsed.canonicalUrl,
        videos: [],
        error: `YouTube RSS feed returned HTTP ${res.status}.`,
      };
    }
    const xml = await res.text();
    const { channelName, videos } = parseYouTubeAtomFeed(xml);
    return {
      ok: true,
      channelId,
      channelName,
      handle,
      channelUrl: parsed.canonicalUrl,
      videos,
    };
  } catch (err) {
    return {
      ok: false,
      channelId,
      handle,
      channelUrl: parsed.canonicalUrl,
      videos: [],
      error: `Failed to fetch YouTube RSS feed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
