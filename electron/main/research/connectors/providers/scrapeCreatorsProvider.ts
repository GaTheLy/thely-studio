import { normalizePost } from '../normalizers/normalizePost';
import { normalizeProfile } from '../normalizers/normalizeProfile';
import type {
  ConnectorCapabilities,
  IngestionStatus,
  NormalizedPost,
  NormalizedProfile,
  ProviderFetchContext,
  ProviderFetchOutput,
  SocialMediaProvider,
  SocialPlatform,
  UnavailableField,
} from '../types';

const BASE_URL = 'https://api.scrapecreators.com';
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_PAGES = 2;

type JsonRecord = Record<string, unknown>;

function asRecord(v: unknown): JsonRecord | undefined {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as JsonRecord) : undefined;
}

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function firstStr(...vals: unknown[]): string | undefined {
  for (const v of vals) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return undefined;
}

function toIsoDate(v: unknown): string | undefined {
  if (typeof v === 'string' && v.trim()) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? v.trim() : d.toISOString();
  }
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
    const ms = v < 10_000_000_000 ? v * 1000 : v;
    return new Date(ms).toISOString();
  }
  return undefined;
}

async function fetchJsonWithRetry(
  url: string,
  apiKey: string,
  fetchImpl: typeof fetch,
): Promise<{ ok: true; data: JsonRecord } | { ok: false; status: IngestionStatus; message: string }> {
  let lastError = 'ScrapeCreators request failed.';
  for (let attempt = 0; attempt < 2; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetchImpl(url, {
        signal: ac.signal,
        headers: {
          'x-api-key': apiKey,
          accept: 'application/json',
        },
      });
      if (res.status === 401 || res.status === 403) {
        return { ok: false, status: 'requires_authorization', message: 'ScrapeCreators API key is invalid or unauthorized. Check Workspace › Setup.' };
      }
      if (res.status === 404) {
        return { ok: false, status: 'not_found', message: 'Profile or post was not found on the platform.' };
      }
      if (res.status === 429) {
        return { ok: false, status: 'rate_limited', message: 'ScrapeCreators rate limit or credit limit reached. Wait a moment or check your credits.' };
      }
      if (res.status >= 500) {
        lastError = `ScrapeCreators returned HTTP ${res.status}.`;
        continue; // Retry once on transient 5xx
      }
      if (!res.ok) {
        return { ok: false, status: 'provider_error', message: `ScrapeCreators returned HTTP ${res.status}.` };
      }
      const parsed = (await res.json()) as unknown;
      const rec = asRecord(parsed);
      if (!rec) {
        return { ok: false, status: 'provider_error', message: 'ScrapeCreators returned an unexpected payload.' };
      }
      return { ok: true, data: rec };
    } catch (err) {
      lastError = err instanceof Error && err.name === 'AbortError'
        ? 'ScrapeCreators request timed out.'
        : err instanceof Error
          ? err.message
          : 'Network error reaching ScrapeCreators.';
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, status: 'provider_error', message: lastError };
}

function mapTikTokVideo(raw: JsonRecord, sourceUrl: string, fetchedAt: string, fallbackUsername?: string, transcriptOverride?: string): NormalizedPost | null {
  const detail = asRecord(raw.aweme_detail) ?? asRecord(raw.itemInfo && asRecord(raw.itemInfo)?.itemStruct) ?? raw;
  const author = asRecord(detail.author) ?? asRecord(raw.author);
  const stats = asRecord(detail.statistics) ?? asRecord(detail.stats) ?? asRecord(raw.statistics) ?? asRecord(raw.stats);
  const video = asRecord(detail.video) ?? asRecord(raw.video);
  const postId = firstStr(detail.aweme_id, detail.id, raw.aweme_id, raw.id);
  if (!postId) return null;

  const username = firstStr(author?.unique_id, author?.uniqueId, detail.author_unique_id, fallbackUsername);
  const permalink = firstStr(detail.share_url, detail.url, raw.url)
    ?? (username ? `https://www.tiktok.com/@${username}/video/${postId}` : sourceUrl);
  const caption = firstStr(detail.desc, raw.desc, detail.title, raw.title);
  const transcript = firstStr(transcriptOverride, raw.transcript, detail.transcript);
  const unavailableFields: UnavailableField[] = [];
  if (!transcript) {
    unavailableFields.push({ field: 'transcript', reason: 'No native TikTok captions returned for this post.' });
  }

  return normalizePost({
    platform: 'tiktok',
    provider: 'scrapecreators',
    accessMethod: 'licensed_provider',
    sourceUrl,
    fetchedAt,
    platformPostId: postId,
    platformUserId: firstStr(author?.uid, author?.id),
    username,
    permalink,
    caption,
    transcript,
    publishedAt: toIsoDate(detail.create_time ?? detail.createTime ?? raw.create_time),
    mediaType: detail.image_post_info ? 'carousel' : 'video',
    thumbnailUrl: firstStr(
      asArray(asRecord(video?.cover)?.url_list)[0],
      video?.cover,
      video?.originCover,
      detail.cover,
    ),
    durationSeconds: typeof video?.duration === 'number'
      ? (video.duration > 1000 ? Math.round(video.duration / 1000) : video.duration)
      : undefined,
    metrics: {
      views: stats?.play_count ?? stats?.playCount ?? stats?.views,
      likes: stats?.digg_count ?? stats?.diggCount ?? stats?.likes,
      comments: stats?.comment_count ?? stats?.commentCount ?? stats?.comments,
      shares: stats?.share_count ?? stats?.shareCount ?? stats?.shares,
      saves: stats?.collect_count ?? stats?.collectCount ?? stats?.saves,
    },
    unavailableFields,
  });
}

function mapInstagramPost(raw: JsonRecord, sourceUrl: string, fetchedAt: string, fallbackUsername?: string, transcriptOverride?: string): NormalizedPost | null {
  const node = asRecord(raw.node) ?? asRecord(raw.data) ?? asRecord(raw.xdt_shortcode_media) ?? raw;
  const owner = asRecord(node.owner) ?? asRecord(node.user);
  const shortcode = firstStr(node.shortcode, node.code, raw.shortcode, raw.code);
  const postId = firstStr(node.id, node.pk, shortcode);
  if (!postId) return null;

  const username = firstStr(owner?.username, node.username, fallbackUsername);
  const isVideo = Boolean(node.is_video || node.media_type === 2 || node.product_type === 'clips' || node.__typename === 'GraphVideo');
  const isCarousel = Boolean(node.media_type === 8 || node.__typename === 'GraphSidecar' || asArray(node.carousel_media).length > 0);
  const mediaType = isCarousel ? 'carousel' : isVideo ? 'video' : 'image';

  const captionEdge = asRecord(asArray(asRecord(node.edge_media_to_caption)?.edges)[0]);
  const caption = firstStr(
    asRecord(captionEdge?.node)?.text,
    asRecord(node.caption)?.text,
    typeof node.caption === 'string' ? node.caption : undefined,
    raw.caption,
  );
  const permalink = firstStr(node.permalink, node.url)
    ?? (shortcode ? `https://www.instagram.com/${isVideo ? 'reel' : 'p'}/${shortcode}/` : sourceUrl);
  const transcript = firstStr(transcriptOverride, raw.transcript, node.transcript);

  const views = node.video_play_count ?? node.play_count ?? node.video_view_count ?? node.view_count;
  const likes = asRecord(node.edge_media_preview_like)?.count ?? node.like_count ?? node.likes;
  const comments = asRecord(node.edge_media_to_comment)?.count ?? node.comment_count ?? node.comments;
  const shares = node.reshare_count ?? node.share_count;
  const saves = node.save_count;

  const unavailableFields: UnavailableField[] = [];
  if (views === undefined) {
    unavailableFields.push({ field: 'metrics.views', reason: isVideo ? 'Play count not returned by provider.' : 'Instagram image/carousel posts do not expose public view counts.' });
  }
  if (saves === undefined) {
    unavailableFields.push({ field: 'metrics.saves', reason: 'Instagram saves are private to the account owner.' });
  }
  if (isVideo && !transcript) {
    unavailableFields.push({ field: 'transcript', reason: 'No transcript returned for this Reel.' });
  }

  return normalizePost({
    platform: 'instagram',
    provider: 'scrapecreators',
    accessMethod: 'licensed_provider',
    sourceUrl,
    fetchedAt,
    platformPostId: shortcode ?? postId,
    platformUserId: firstStr(owner?.id, owner?.pk),
    username,
    permalink,
    caption,
    transcript,
    publishedAt: toIsoDate(node.taken_at_timestamp ?? node.taken_at ?? node.timestamp),
    mediaType,
    thumbnailUrl: firstStr(node.display_url, node.thumbnail_src, asRecord(asArray(asRecord(node.image_versions2)?.candidates)[0])?.url),
    durationSeconds: typeof node.video_duration === 'number' ? node.video_duration : undefined,
    metrics: { views, likes, comments, shares, saves },
    unavailableFields,
  });
}

/**
 * Verifies a ScrapeCreators API key via the zero-credit `/v1/account/credit-balance` endpoint.
 */
export async function testScrapeCreatorsKey(
  rawKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; detail: string; creditCount?: number }> {
  const apiKey = rawKey.trim();
  if (!apiKey) return { ok: false, detail: 'Paste a non-empty ScrapeCreators API key.' };
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 8_000);
  try {
    const res = await fetchImpl(`${BASE_URL}/v1/account/credit-balance`, {
      signal: ac.signal,
      headers: { 'x-api-key': apiKey, accept: 'application/json' },
    });
    if (res.status === 401 || res.status === 403) {
      return { ok: false, detail: 'Invalid ScrapeCreators API key. Check your key at scrapecreators.com.' };
    }
    if (!res.ok) {
      return { ok: false, detail: `ScrapeCreators returned HTTP ${res.status}.` };
    }
    const data = (await res.json().catch(() => ({}))) as { creditCount?: number; credits?: number };
    const credits = typeof data.creditCount === 'number' ? data.creditCount : typeof data.credits === 'number' ? data.credits : undefined;
    return {
      ok: true,
      detail: credits !== undefined ? `Connected · ${credits.toLocaleString()} credits remaining.` : 'Connected to ScrapeCreators.',
      ...(credits !== undefined ? { creditCount: credits } : {}),
    };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error && err.name === 'AbortError'
        ? 'Verification timed out. Check your internet connection.'
        : err instanceof Error
          ? err.message
          : 'Could not reach ScrapeCreators.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Licensed third-party data provider backed by ScrapeCreators (`https://api.scrapecreators.com`).
 * Supports public TikTok & Instagram profiles, paginated post listings, individual posts/Reels, and transcripts.
 */
export function createScrapeCreatorsProvider(getApiKey: () => string | undefined): SocialMediaProvider {
  const caps: ConnectorCapabilities = {
    profileData: true,
    postMetadata: true,
    metrics: true,
    captions: true,
    profilePostListing: true,
    pagination: true,
  };

  return {
    id: 'scrapecreators',
    displayName: 'ScrapeCreators',
    platforms: ['tiktok', 'instagram'],
    accessMethod: 'licensed_provider',
    priority: 10,
    isConfigured: () => Boolean(getApiKey()?.trim()),
    capabilities: () => caps,
    supports: (platform: SocialPlatform) => platform === 'tiktok' || platform === 'instagram',

    async fetch(ctx: ProviderFetchContext): Promise<ProviderFetchOutput> {
      const apiKey = getApiKey()?.trim();
      if (!apiKey) {
        return {
          status: 'requires_authorization',
          provider: 'scrapecreators',
          accessMethod: 'licensed_provider',
          availableFields: [],
          unavailableFields: [
            { field: 'all', reason: 'No ScrapeCreators API key saved. Add your key in Workspace › Setup (100 free credits on signup).' },
          ],
          message: 'Add a ScrapeCreators API key in Workspace › Setup to fetch public TikTok & Instagram profiles and posts.',
        };
      }

      const { parsed, requestedData, maxPosts, fetchImpl, now } = ctx;
      const fetchedAt = now();

      if (parsed.platform === 'tiktok' && parsed.urlType === 'profile') {
        const handle = parsed.username ?? '';
        const profRes = await fetchJsonWithRetry(
          `${BASE_URL}/v1/tiktok/profile?handle=${encodeURIComponent(handle)}`,
          apiKey,
          fetchImpl,
        );
        if (!profRes.ok) {
          return {
            status: profRes.status,
            provider: 'scrapecreators',
            accessMethod: 'licensed_provider',
            availableFields: [],
            unavailableFields: [{ field: 'profile', reason: profRes.message }],
            message: profRes.message,
          };
        }
        const user = asRecord(profRes.data.user) ?? profRes.data;
        const stats = asRecord(profRes.data.stats) ?? asRecord(user.stats) ?? profRes.data;
        if (user.privateAccount === true || user.secret === true) {
          const profile = normalizeProfile({
            platform: 'tiktok',
            provider: 'scrapecreators',
            accessMethod: 'licensed_provider',
            sourceUrl: parsed.normalizedUrl,
            fetchedAt,
            platformUserId: firstStr(user.id, user.uid),
            username: firstStr(user.uniqueId, user.unique_id, handle) ?? handle,
            displayName: firstStr(user.nickname, user.displayName),
            bio: firstStr(user.signature, user.bio),
            profileImageUrl: firstStr(user.avatarLarger, user.avatarMedium),
            profileUrl: parsed.normalizedUrl,
            followerCount: stats.followerCount as number | undefined,
            followingCount: stats.followingCount as number | undefined,
            totalLikes: stats.heartCount as number | undefined,
            postCount: stats.videoCount as number | undefined,
            isVerified: typeof user.verified === 'boolean' ? user.verified : undefined,
            unavailableFields: [{ field: 'posts', reason: 'This TikTok account is private.' }],
          });
          return {
            status: 'private_or_unavailable',
            provider: 'scrapecreators',
            accessMethod: 'licensed_provider',
            profile,
            posts: [],
            availableFields: profile.provenance.availableFields,
            unavailableFields: [{ field: 'posts', reason: 'This TikTok account is private.' }],
            message: `@${profile.username} is a private TikTok account. Public baseline info was read, but posts are unavailable.`,
          };
        }

        const profile: NormalizedProfile = normalizeProfile({
          platform: 'tiktok',
          provider: 'scrapecreators',
          accessMethod: 'licensed_provider',
          sourceUrl: parsed.normalizedUrl,
          fetchedAt,
          platformUserId: firstStr(user.id, user.uid),
          username: firstStr(user.uniqueId, user.unique_id, handle) ?? handle,
          displayName: firstStr(user.nickname, user.displayName),
          bio: firstStr(user.signature, user.bio),
          profileImageUrl: firstStr(user.avatarLarger, user.avatarMedium),
          profileUrl: parsed.normalizedUrl,
          followerCount: stats.followerCount as number | undefined,
          followingCount: stats.followingCount as number | undefined,
          totalLikes: (stats.heartCount ?? stats.heart) as number | undefined,
          postCount: stats.videoCount as number | undefined,
          isVerified: typeof user.verified === 'boolean' ? user.verified : undefined,
        });

        const posts: NormalizedPost[] = [];
        const unavailableFields: UnavailableField[] = [...profile.provenance.unavailableFields];

        if (requestedData.includes('posts')) {
          let cursor: string | undefined;
          for (let page = 0; page < MAX_PAGES && posts.length < maxPosts; page++) {
            const qs = new URLSearchParams({ handle: profile.username });
            if (profile.platformUserId) qs.set('user_id', profile.platformUserId);
            if (cursor) qs.set('max_cursor', cursor);
            const vidsRes = await fetchJsonWithRetry(`${BASE_URL}/v3/tiktok/profile/videos?${qs.toString()}`, apiKey, fetchImpl);
            if (!vidsRes.ok) {
              unavailableFields.push({ field: 'posts', reason: vidsRes.message });
              break;
            }
            const rawList = asArray(vidsRes.data.aweme_list ?? vidsRes.data.videos ?? vidsRes.data.items);
            for (const item of rawList) {
              if (posts.length >= maxPosts) break;
              const rec = asRecord(item);
              if (!rec) continue;
              const mapped = mapTikTokVideo(rec, parsed.normalizedUrl, fetchedAt, profile.username);
              if (mapped) posts.push(mapped);
            }
            const hasMore = Boolean(vidsRes.data.has_more);
            const nextCursor = firstStr(
              typeof vidsRes.data.max_cursor === 'number' ? String(vidsRes.data.max_cursor) : vidsRes.data.max_cursor,
            );
            if (!hasMore || !nextCursor || nextCursor === cursor) break;
            cursor = nextCursor;
          }
        }

        const status: IngestionStatus = unavailableFields.some((u) => u.field === 'posts') ? 'partial_success' : 'success';
        return {
          status,
          provider: 'scrapecreators',
          accessMethod: 'licensed_provider',
          profile,
          posts,
          availableFields: [...new Set([...profile.provenance.availableFields, ...(posts.length > 0 ? ['posts', 'metrics'] : [])])],
          unavailableFields,
          message: `Fetched TikTok profile @${profile.username}${posts.length > 0 ? ` with ${posts.length} posts` : ''}.`,
        };
      }

      if (parsed.platform === 'tiktok' && parsed.urlType === 'post') {
        const qs = new URLSearchParams({ url: parsed.normalizedUrl });
        if (requestedData.includes('captions')) qs.set('get_transcript', 'true');
        const vidRes = await fetchJsonWithRetry(`${BASE_URL}/v2/tiktok/video?${qs.toString()}`, apiKey, fetchImpl);
        if (!vidRes.ok) {
          return {
            status: vidRes.status,
            provider: 'scrapecreators',
            accessMethod: 'licensed_provider',
            availableFields: [],
            unavailableFields: [{ field: 'post', reason: vidRes.message }],
            message: vidRes.message,
          };
        }
        const post = mapTikTokVideo(vidRes.data, parsed.normalizedUrl, fetchedAt, parsed.username);
        if (!post) {
          return {
            status: 'not_found',
            provider: 'scrapecreators',
            accessMethod: 'licensed_provider',
            availableFields: [],
            unavailableFields: [{ field: 'post', reason: 'TikTok video details were empty or unavailable.' }],
            message: 'Could not extract TikTok video data from this URL.',
          };
        }
        const status: IngestionStatus = post.provenance.unavailableFields.length > 0 ? 'partial_success' : 'success';
        return {
          status,
          provider: 'scrapecreators',
          accessMethod: 'licensed_provider',
          post,
          posts: [post],
          availableFields: post.provenance.availableFields,
          unavailableFields: post.provenance.unavailableFields,
          message: `Fetched TikTok post${post.username ? ` by @${post.username}` : ''}.`,
        };
      }

      if (parsed.platform === 'instagram' && parsed.urlType === 'profile') {
        const handle = parsed.username ?? '';
        const profRes = await fetchJsonWithRetry(
          `${BASE_URL}/v1/instagram/profile?handle=${encodeURIComponent(handle)}`,
          apiKey,
          fetchImpl,
        );
        if (!profRes.ok) {
          return {
            status: profRes.status,
            provider: 'scrapecreators',
            accessMethod: 'licensed_provider',
            availableFields: [],
            unavailableFields: [{ field: 'profile', reason: profRes.message }],
            message: profRes.message,
          };
        }
        const dataWrap = asRecord(profRes.data.data) ?? profRes.data;
        const user = asRecord(dataWrap.user) ?? dataWrap;
        const isPrivate = user.is_private === true;
        const profile = normalizeProfile({
          platform: 'instagram',
          provider: 'scrapecreators',
          accessMethod: 'licensed_provider',
          sourceUrl: parsed.normalizedUrl,
          fetchedAt,
          platformUserId: firstStr(user.id, user.pk),
          username: firstStr(user.username, handle) ?? handle,
          displayName: firstStr(user.full_name, user.fullName),
          bio: firstStr(user.biography, user.bio),
          profileImageUrl: firstStr(user.profile_pic_url_hd, user.profile_pic_url),
          profileUrl: parsed.normalizedUrl,
          followerCount: (asRecord(user.edge_followed_by)?.count ?? user.follower_count) as number | undefined,
          followingCount: (asRecord(user.edge_follow)?.count ?? user.following_count) as number | undefined,
          postCount: (asRecord(user.edge_owner_to_timeline_media)?.count ?? user.media_count) as number | undefined,
          isVerified: typeof user.is_verified === 'boolean' ? user.is_verified : undefined,
          unavailableFields: isPrivate ? [{ field: 'posts', reason: 'This Instagram account is private.' }] : [],
        });

        if (isPrivate) {
          return {
            status: 'private_or_unavailable',
            provider: 'scrapecreators',
            accessMethod: 'licensed_provider',
            profile,
            posts: [],
            availableFields: profile.provenance.availableFields,
            unavailableFields: [{ field: 'posts', reason: 'This Instagram account is private.' }],
            message: `@${profile.username} is a private Instagram account. Public baseline info was read, but posts are unavailable.`,
          };
        }

        const posts: NormalizedPost[] = [];
        const unavailableFields: UnavailableField[] = [...profile.provenance.unavailableFields];

        if (requestedData.includes('posts')) {
          let nextMaxId: string | undefined;
          for (let page = 0; page < MAX_PAGES && posts.length < maxPosts; page++) {
            const qs = new URLSearchParams({ handle: profile.username, require_play_counts: 'true' });
            if (nextMaxId) qs.set('next_max_id', nextMaxId);
            const postsRes = await fetchJsonWithRetry(`${BASE_URL}/v2/instagram/user/posts?${qs.toString()}`, apiKey, fetchImpl);
            if (!postsRes.ok) {
              unavailableFields.push({ field: 'posts', reason: postsRes.message });
              break;
            }
            const items = asArray(postsRes.data.items ?? postsRes.data.posts ?? asRecord(postsRes.data.data)?.items);
            for (const item of items) {
              if (posts.length >= maxPosts) break;
              const rec = asRecord(item);
              if (!rec) continue;
              const mapped = mapInstagramPost(rec, parsed.normalizedUrl, fetchedAt, profile.username);
              if (mapped) posts.push(mapped);
            }
            const next = firstStr(postsRes.data.next_max_id);
            if (!next || next === nextMaxId) break;
            nextMaxId = next;
          }
        }

        const status: IngestionStatus = unavailableFields.some((u) => u.field === 'posts') ? 'partial_success' : 'success';
        return {
          status,
          provider: 'scrapecreators',
          accessMethod: 'licensed_provider',
          profile,
          posts,
          availableFields: [...new Set([...profile.provenance.availableFields, ...(posts.length > 0 ? ['posts', 'metrics'] : [])])],
          unavailableFields,
          message: `Fetched Instagram profile @${profile.username}${posts.length > 0 ? ` with ${posts.length} posts` : ''}.`,
        };
      }

      // Instagram individual post / Reel
      const postRes = await fetchJsonWithRetry(
        `${BASE_URL}/v1/instagram/post?url=${encodeURIComponent(parsed.normalizedUrl)}`,
        apiKey,
        fetchImpl,
      );
      if (!postRes.ok) {
        return {
          status: postRes.status,
          provider: 'scrapecreators',
          accessMethod: 'licensed_provider',
          availableFields: [],
          unavailableFields: [{ field: 'post', reason: postRes.message }],
          message: postRes.message,
        };
      }

      let transcriptOverride: string | undefined;
      if (requestedData.includes('captions')) {
        const tRes = await fetchJsonWithRetry(
          `${BASE_URL}/v2/instagram/media/transcript?url=${encodeURIComponent(parsed.normalizedUrl)}`,
          apiKey,
          fetchImpl,
        );
        if (tRes.ok) {
          const list = asArray(tRes.data.transcripts);
          const firstTranscript = asRecord(list[0]);
          transcriptOverride = firstStr(tRes.data.transcript, firstTranscript?.text);
        }
      }

      const post = mapInstagramPost(postRes.data, parsed.normalizedUrl, fetchedAt, parsed.username, transcriptOverride);
      if (!post) {
        return {
          status: 'not_found',
          provider: 'scrapecreators',
          accessMethod: 'licensed_provider',
          availableFields: [],
          unavailableFields: [{ field: 'post', reason: 'Instagram post details were empty or unavailable.' }],
          message: 'Could not extract Instagram post data from this URL.',
        };
      }
      const status: IngestionStatus = post.provenance.unavailableFields.length > 0 ? 'partial_success' : 'success';
      return {
        status,
        provider: 'scrapecreators',
        accessMethod: 'licensed_provider',
        post,
        posts: [post],
        availableFields: post.provenance.availableFields,
        unavailableFields: post.provenance.unavailableFields,
        message: `Fetched Instagram ${post.mediaType === 'video' ? 'Reel' : 'post'}${post.username ? ` by @${post.username}` : ''}.`,
      };
    },
  };
}
