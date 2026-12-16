import { normalizePost } from '../normalizers/normalizePost';
import type {
  ConnectorCapabilities,
  ProviderFetchContext,
  ProviderFetchOutput,
  SocialMediaProvider,
  SocialPlatform,
  SocialUrlType,
  UnavailableField,
} from '../types';

const TIMEOUT_MS = 8_000;

/**
 * Zero-key fallback provider using TikTok's official public oEmbed endpoint (`https://www.tiktok.com/oembed`).
 * Honestly reports `partial_success` with explicit `unavailableFields` for metrics and transcripts.
 */
export function createTikTokOembedProvider(): SocialMediaProvider {
  const caps: ConnectorCapabilities = {
    profileData: false,
    postMetadata: true,
    metrics: false,
    captions: false,
    profilePostListing: false,
    pagination: false,
  };

  return {
    id: 'tiktok_oembed',
    displayName: 'TikTok Public oEmbed',
    platforms: ['tiktok'],
    accessMethod: 'public_oembed',
    priority: 50,
    isConfigured: () => true,
    capabilities: () => caps,
    supports: (platform: SocialPlatform, urlType: SocialUrlType) => platform === 'tiktok' && urlType === 'post',

    async fetch(ctx: ProviderFetchContext): Promise<ProviderFetchOutput> {
      const { parsed, fetchImpl, now } = ctx;
      const fetchedAt = now();
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
      try {
        const res = await fetchImpl(`https://www.tiktok.com/oembed?url=${encodeURIComponent(parsed.normalizedUrl)}`, {
          signal: ac.signal,
          headers: { accept: 'application/json' },
        });
        if (res.status === 404) {
          return {
            status: 'not_found',
            provider: 'tiktok_oembed',
            accessMethod: 'public_oembed',
            availableFields: [],
            unavailableFields: [{ field: 'post', reason: 'TikTok oEmbed returned 404 (post not found or unavailable).' }],
            message: 'TikTok post was not found via public oEmbed.',
          };
        }
        if (res.status === 429) {
          return {
            status: 'rate_limited',
            provider: 'tiktok_oembed',
            accessMethod: 'public_oembed',
            availableFields: [],
            unavailableFields: [{ field: 'post', reason: 'TikTok oEmbed rate limit reached.' }],
            message: 'TikTok public oEmbed rate limit reached. Try again shortly.',
          };
        }
        if (!res.ok) {
          return {
            status: 'provider_error',
            provider: 'tiktok_oembed',
            accessMethod: 'public_oembed',
            availableFields: [],
            unavailableFields: [{ field: 'post', reason: `TikTok oEmbed returned HTTP ${res.status}.` }],
            message: `TikTok oEmbed returned HTTP ${res.status}.`,
          };
        }

        const data = (await res.json()) as {
          title?: string;
          author_name?: string;
          author_unique_id?: string;
          thumbnail_url?: string;
          embed_product_id?: string;
        };

        const unavailableFields: UnavailableField[] = [
          { field: 'metrics.views', reason: 'Not exposed by TikTok public oEmbed. Add a ScrapeCreators key in Setup for metrics.' },
          { field: 'metrics.likes', reason: 'Not exposed by TikTok public oEmbed.' },
          { field: 'metrics.comments', reason: 'Not exposed by TikTok public oEmbed.' },
          { field: 'metrics.shares', reason: 'Not exposed by TikTok public oEmbed.' },
          { field: 'transcript', reason: 'Not exposed by TikTok public oEmbed.' },
        ];

        const hasMeaningfulMetadata = Boolean(data.title?.trim() || data.author_unique_id?.trim() || data.author_name?.trim());
        if (!hasMeaningfulMetadata) {
          return {
            status: 'private_or_unavailable',
            provider: 'tiktok_oembed',
            accessMethod: 'public_oembed',
            availableFields: [],
            unavailableFields: [
              { field: 'caption', reason: 'TikTok oEmbed returned no caption or author metadata for this clip.' },
              ...unavailableFields,
            ],
            message: 'TikTok oEmbed returned no caption or creator details for this video. Add a ScrapeCreators key in Workspace › Setup for full extraction.',
          };
        }

        const post = normalizePost({
          platform: 'tiktok',
          provider: 'tiktok_oembed',
          accessMethod: 'public_oembed',
          sourceUrl: parsed.normalizedUrl,
          fetchedAt,
          platformPostId: data.embed_product_id || parsed.postId || parsed.normalizedUrl,
          username: data.author_unique_id || parsed.username || data.author_name,
          permalink: parsed.normalizedUrl,
          caption: data.title,
          title: data.title,
          mediaType: 'video',
          thumbnailUrl: data.thumbnail_url,
          unavailableFields,
        });

        return {
          status: 'partial_success',
          provider: 'tiktok_oembed',
          accessMethod: 'public_oembed',
          post,
          posts: [post],
          availableFields: post.provenance.availableFields,
          unavailableFields,
          message: 'Fetched basic TikTok metadata via public oEmbed (metrics and transcript require a configured social data provider).',
        };
      } catch (err) {
        return {
          status: 'provider_error',
          provider: 'tiktok_oembed',
          accessMethod: 'public_oembed',
          availableFields: [],
          unavailableFields: [{ field: 'post', reason: err instanceof Error ? err.message : 'Network error.' }],
          message: err instanceof Error && err.name === 'AbortError'
            ? 'TikTok oEmbed request timed out.'
            : 'Could not reach TikTok oEmbed.',
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
