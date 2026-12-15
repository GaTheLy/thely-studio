import { clipText, decodeEntities, safeHttpUrl } from './feeds';

const FETCH_TIMEOUT_MS = 10_000;
const MAX_TRANSCRIPT_CHARS = 4_000;
const MAX_DESCRIPTION_CHARS = 1_200;

export interface VideoReference {
  url: string;
  platform: 'youtube' | 'tiktok' | 'instagram' | 'web';
  host: string;
  videoId?: string;
  title?: string;
  author?: string;
  lengthSeconds?: number;
  viewCount?: number;
  viewCountLabel?: string;
  publishDate?: string;
  description?: string;
  transcript?: string;
  transcriptLanguage?: string;
  transcriptStatus: 'ok' | 'unavailable' | 'unsupported';
  note?: string;
}

interface CaptionTrack {
  baseUrl?: string;
  languageCode?: string;
  kind?: string;
}

interface PlayerResponse {
  videoDetails?: {
    videoId?: string;
    title?: string;
    author?: string;
    lengthSeconds?: string;
    viewCount?: string;
    shortDescription?: string;
  };
  microformat?: {
    playerMicroformatRenderer?: {
      publishDate?: string;
    };
  };
  captions?: {
    playerCaptionsTracklistRenderer?: {
      captionTracks?: CaptionTrack[];
    };
  };
}

export function formatViewCount(count: number | undefined): string | undefined {
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) return undefined;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(count >= 10_000_000 ? 0 : 1)}M views`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(count >= 100_000 ? 0 : 1)}k views`;
  return `${count} views`;
}

/** Extracts the 11-char YouTube video ID from watch, shorts, youtu.be, or embed URLs. */
export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{6,20}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1] && /^[A-Za-z0-9_-]{6,20}$/.test(parts[1])) {
        return parts[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** Safely extracts the JSON object assigned to `ytInitialPlayerResponse` using balanced brace scanning. */
export function extractPlayerResponseFromHtml(html: string): PlayerResponse | null {
  const marker = /ytInitialPlayerResponse\s*=\s*\{/.exec(html);
  if (!marker) return null;
  const start = marker.index + marker[0].length - 1;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1)) as PlayerResponse;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function pickCaptionTrack(tracks: CaptionTrack[] | undefined): CaptionTrack | undefined {
  if (!tracks || tracks.length === 0) return undefined;
  const valid = tracks.filter((t) => typeof t.baseUrl === 'string' && /^https?:\/\//i.test(t.baseUrl));
  if (valid.length === 0) return undefined;
  const manualId = valid.find((t) => t.languageCode?.toLowerCase().startsWith('id') && t.kind !== 'asr');
  if (manualId) return manualId;
  const manualEn = valid.find((t) => t.languageCode?.toLowerCase().startsWith('en') && t.kind !== 'asr');
  if (manualEn) return manualEn;
  const asrId = valid.find((t) => t.languageCode?.toLowerCase().startsWith('id'));
  if (asrId) return asrId;
  const asrEn = valid.find((t) => t.languageCode?.toLowerCase().startsWith('en'));
  if (asrEn) return asrEn;
  return valid[0];
}

export function parseCaptionXml(xml: string): string {
  const segments: string[] = [];
  const regex = /<(?:text|p)\b[^>]*>([\s\S]*?)<\/(?:text|p)>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(xml)) !== null) {
    const clean = decodeEntities(m[1] ?? '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (clean) segments.push(clean);
  }
  const joined = segments.join(' ').replace(/\s+/g, ' ').trim();
  return joined.length > MAX_TRANSCRIPT_CHARS ? `${joined.slice(0, MAX_TRANSCRIPT_CHARS - 1).trimEnd()}…` : joined;
}

function detectPlatform(host: string): VideoReference['platform'] {
  const h = host.toLowerCase();
  if (h.includes('youtube.com') || h === 'youtu.be') return 'youtube';
  if (h.includes('tiktok.com')) return 'tiktok';
  if (h.includes('instagram.com')) return 'instagram';
  return 'web';
}

/**
 * Fetches public metadata + available captions for a reference video URL (SSRF-safe).
 * Never fabricates transcripts: returns `transcriptStatus: 'unavailable'` or `'unsupported'` honestly.
 */
export async function fetchVideoReference(
  rawUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<VideoReference> {
  const cleanUrl = safeHttpUrl(rawUrl);
  if (!cleanUrl) {
    throw new Error('Provide a valid public http(s) video URL.');
  }
  const host = new URL(cleanUrl).hostname.replace(/^www\./, '');
  const platform = detectPlatform(host);
  const videoId = extractYouTubeVideoId(cleanUrl);

  if (!videoId) {
    if (platform === 'tiktok') {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
      try {
        const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(cleanUrl)}`;
        const res = await fetchImpl(oembedUrl, {
          signal: ac.signal,
          headers: { accept: 'application/json' },
        });
        if (res.ok) {
          const data = (await res.json()) as {
            title?: string;
            author_name?: string;
            author_unique_id?: string;
          };
          const title = data.title ? clipText(data.title, 400) : undefined;
          const author = data.author_unique_id
            ? `@${data.author_unique_id.replace(/^@/, '')}`
            : data.author_name
              ? clipText(data.author_name, 100)
              : undefined;
          if (title || author) {
            return {
              url: cleanUrl,
              platform: 'tiktok',
              host,
              ...(title ? { title } : {}),
              ...(author ? { author } : {}),
              transcriptStatus: 'unavailable',
              note: 'Fetched caption & creator via TikTok oEmbed. Spoken transcript and view counts are not exposed publicly by TikTok.',
            };
          }
        }
      } catch {
        // Fall through to honest unsupported note.
      } finally {
        clearTimeout(timer);
      }
    }

    return {
      url: cleanUrl,
      platform,
      host,
      transcriptStatus: 'unsupported',
      note:
        platform === 'tiktok' || platform === 'instagram'
          ? `Direct caption extraction is not available for ${host}. Use the creator's pasted notes/transcript or public web info.`
          : `Not a YouTube video URL (${host}). Use the creator's notes or web search if available.`,
    };
  }

  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetchImpl(watchUrl, {
      signal: ac.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    });
    if (!res.ok) {
      return {
        url: watchUrl,
        platform: 'youtube',
        host: 'youtube.com',
        videoId,
        transcriptStatus: 'unavailable',
        note: `YouTube returned HTTP ${res.status}. Ask the creator to paste a brief summary or transcript if needed.`,
      };
    }
    const html = await res.text();
    const player = extractPlayerResponseFromHtml(html);
    const details = player?.videoDetails;
    const title = details?.title ? clipText(details.title, 200) : undefined;
    const author = details?.author ? clipText(details.author, 100) : undefined;
    const lengthSeconds = details?.lengthSeconds ? Number(details.lengthSeconds) : undefined;
    const viewCount = details?.viewCount ? Number(details.viewCount) : undefined;
    const publishDate = player?.microformat?.playerMicroformatRenderer?.publishDate;
    const description = details?.shortDescription ? clipText(details.shortDescription, MAX_DESCRIPTION_CHARS) : undefined;

    const track = pickCaptionTrack(player?.captions?.playerCaptionsTracklistRenderer?.captionTracks);
    let transcript: string | undefined;
    let transcriptLanguage: string | undefined;
    let transcriptStatus: VideoReference['transcriptStatus'] = 'unavailable';

    if (track?.baseUrl) {
      const capUrl = safeHttpUrl(track.baseUrl);
      if (capUrl) {
        try {
          const capRes = await fetchImpl(capUrl, { signal: ac.signal });
          if (capRes.ok) {
            const xml = await capRes.text();
            const parsed = parseCaptionXml(xml);
            if (parsed) {
              transcript = parsed;
              transcriptLanguage = track.languageCode;
              transcriptStatus = 'ok';
            }
          }
        } catch {
          // Caption fetch failed — fall back honestly to metadata only.
        }
      }
    }

    return {
      url: watchUrl,
      platform: 'youtube',
      host: 'youtube.com',
      videoId,
      ...(title ? { title } : {}),
      ...(author ? { author } : {}),
      ...(typeof lengthSeconds === 'number' && Number.isFinite(lengthSeconds) ? { lengthSeconds } : {}),
      ...(typeof viewCount === 'number' && Number.isFinite(viewCount) ? { viewCount, viewCountLabel: formatViewCount(viewCount) } : {}),
      ...(publishDate ? { publishDate } : {}),
      ...(description ? { description } : {}),
      ...(transcript ? { transcript, transcriptLanguage } : {}),
      transcriptStatus,
      ...(transcriptStatus === 'unavailable'
        ? { note: 'Public captions were not available on this video; analysis is based on title, description, and metadata only.' }
        : {}),
    };
  } catch (err) {
    return {
      url: watchUrl,
      platform: 'youtube',
      host: 'youtube.com',
      videoId,
      transcriptStatus: 'unavailable',
      note: err instanceof Error && err.name === 'AbortError'
        ? 'Fetching YouTube page timed out.'
        : 'Could not reach YouTube to inspect this video.',
    };
  } finally {
    clearTimeout(timer);
  }
}
