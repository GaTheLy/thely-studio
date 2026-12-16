import { safeHttpUrl } from '../feeds';
import type { ParsedSocialUrl } from './types';

const INSTAGRAM_RESERVED_SEGMENTS = new Set([
  'p',
  'reel',
  'reels',
  'tv',
  'stories',
  'explore',
  'accounts',
  'direct',
  'developer',
  'about',
  'legal',
  'privacy',
  'api',
  'graphql',
]);

const TIKTOK_SHORT_HOSTS = new Set(['vm.tiktok.com', 'vt.tiktok.com']);

/**
 * Validates and normalizes a TikTok or Instagram profile/post URL, stripping tracking parameters
 * and rejecting private/local/unrelated URLs.
 */
export function parseSocialUrl(rawUrl: string): ParsedSocialUrl | null {
  const safe = safeHttpUrl(rawUrl);
  if (!safe) return null;

  let u: URL;
  try {
    u = new URL(safe);
  } catch {
    return null;
  }

  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const segments = u.pathname.split('/').filter(Boolean);

  // TikTok short links (vm.tiktok.com / vt.tiktok.com) -> treated as post URLs pending redirect resolution
  if (TIKTOK_SHORT_HOSTS.has(host)) {
    if (segments.length === 0) return null;
    const code = segments[0];
    if (!code || !/^[A-Za-z0-9_-]{4,40}$/.test(code)) return null;
    return {
      platform: 'tiktok',
      urlType: 'post',
      normalizedUrl: `https://${host}/${code}`,
      originalUrl: safe,
      postId: code,
      isShortLink: true,
    };
  }

  // TikTok canonical hosts
  if (host === 'tiktok.com' || host === 'm.tiktok.com') {
    if (segments.length === 0) return null;

    // https://www.tiktok.com/@username/video/123456789 (or /photo/123456789)
    if (segments[0]?.startsWith('@') && (segments[1] === 'video' || segments[1] === 'photo') && segments[2]) {
      const username = segments[0].slice(1);
      const postId = segments[2];
      if (!/^[A-Za-z0-9._]{2,40}$/.test(username) || !/^\d{5,30}$/.test(postId)) return null;
      return {
        platform: 'tiktok',
        urlType: 'post',
        normalizedUrl: `https://www.tiktok.com/@${username}/${segments[1]}/${postId}`,
        originalUrl: safe,
        username,
        postId,
      };
    }

    // https://m.tiktok.com/v/123456789.html
    if (segments[0] === 'v' && segments[1]) {
      const postId = segments[1].replace(/\.html$/i, '');
      if (!/^\d{5,30}$/.test(postId)) return null;
      return {
        platform: 'tiktok',
        urlType: 'post',
        normalizedUrl: `https://www.tiktok.com/video/${postId}`,
        originalUrl: safe,
        postId,
      };
    }

    // https://www.tiktok.com/@username
    if (segments[0]?.startsWith('@') && segments.length === 1) {
      const username = segments[0].slice(1);
      if (!/^[A-Za-z0-9._]{2,40}$/.test(username)) return null;
      return {
        platform: 'tiktok',
        urlType: 'profile',
        normalizedUrl: `https://www.tiktok.com/@${username}`,
        originalUrl: safe,
        username,
      };
    }

    return null;
  }

  // Instagram canonical hosts
  if (host === 'instagram.com' || host === 'm.instagram.com' || host === 'instagr.am') {
    if (segments.length === 0) return null;

    // https://www.instagram.com/p/SHORTCODE/ or /reel/SHORTCODE/ or /reels/SHORTCODE/ or /tv/SHORTCODE/
    if ((segments[0] === 'p' || segments[0] === 'reel' || segments[0] === 'reels' || segments[0] === 'tv') && segments[1]) {
      const shortcode = segments[1];
      if (!/^[A-Za-z0-9_-]{5,40}$/.test(shortcode)) return null;
      const kind = segments[0] === 'reels' ? 'reel' : segments[0];
      return {
        platform: 'instagram',
        urlType: 'post',
        normalizedUrl: `https://www.instagram.com/${kind}/${shortcode}/`,
        originalUrl: safe,
        postId: shortcode,
      };
    }

    // https://www.instagram.com/username/reel/SHORTCODE/ or /username/p/SHORTCODE/
    const seg0 = segments[0];
    const seg1 = segments[1];
    const seg2 = segments[2];
    if (
      seg0 &&
      !INSTAGRAM_RESERVED_SEGMENTS.has(seg0.toLowerCase()) &&
      (seg1 === 'p' || seg1 === 'reel' || seg1 === 'reels') &&
      seg2
    ) {
      const username = seg0;
      const shortcode = seg2;
      if (!/^[A-Za-z0-9._]{1,30}$/.test(username) || !/^[A-Za-z0-9_-]{5,40}$/.test(shortcode)) return null;
      const kind = seg1 === 'reels' ? 'reel' : seg1;
      return {
        platform: 'instagram',
        urlType: 'post',
        normalizedUrl: `https://www.instagram.com/${kind}/${shortcode}/`,
        originalUrl: safe,
        username,
        postId: shortcode,
      };
    }

    // https://www.instagram.com/username/
    if (segments.length === 1 && seg0 && !INSTAGRAM_RESERVED_SEGMENTS.has(seg0.toLowerCase())) {
      const username = seg0.replace(/^@/, '');
      if (!/^[A-Za-z0-9._]{1,30}$/.test(username)) return null;
      return {
        platform: 'instagram',
        urlType: 'profile',
        normalizedUrl: `https://www.instagram.com/${username}/`,
        originalUrl: safe,
        username,
      };
    }

    return null;
  }

  return null;
}

/**
 * Resolves supported short links (e.g., `vm.tiktok.com/...`) via a bounded redirect lookup
 * without downloading the page body. Returns the original parsed URL if resolution fails.
 */
export async function resolveShortSocialUrl(
  parsed: ParsedSocialUrl,
  fetchImpl: typeof fetch = fetch,
): Promise<ParsedSocialUrl> {
  if (!parsed.isShortLink) return parsed;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 6_000);
  try {
    const res = await fetchImpl(parsed.normalizedUrl, {
      method: 'HEAD',
      redirect: 'manual',
      signal: ac.signal,
    });
    const loc = res.headers.get('location');
    if (loc) {
      const resolved = parseSocialUrl(loc);
      if (resolved && resolved.platform === parsed.platform) {
        return { ...resolved, originalUrl: parsed.originalUrl };
      }
    }
    if (res.url && res.url !== parsed.normalizedUrl) {
      const resolved = parseSocialUrl(res.url);
      if (resolved && resolved.platform === parsed.platform) {
        return { ...resolved, originalUrl: parsed.originalUrl };
      }
    }
  } catch {
    // Keep original short URL if redirect lookup is blocked or times out.
  } finally {
    clearTimeout(timer);
  }
  return parsed;
}
