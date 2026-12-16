import {
  computeChannelAudit,
  type AuditPlatform,
  type AuditPostInput,
  type ChannelAuditStats,
} from '../../../../src/domain/channelAudit';
import type { SocialIngestionResult } from '../../../../src/domain/social';
import { parseSocialUrl } from '../connectors/urlParser';
import { fetchYouTubeChannelFeed, parseYouTubeChannelUrl } from '../youtubeChannel';

export interface ProfileAuditResult {
  ok: boolean;
  platform: AuditPlatform | 'unknown';
  status: 'success' | 'partial_success' | 'requires_authorization' | 'unsupported' | 'error';
  profile?: {
    name?: string;
    handle?: string;
    url: string;
    bio?: string;
    followerCount?: number;
    postCount?: number;
    isVerified?: boolean;
  };
  stats?: ChannelAuditStats;
  posts: AuditPostInput[];
  coverageNote: string;
  provider?: string;
  message?: string;
  unavailableFields?: { field: string; reason: string }[];
}

export async function runProfileAudit(
  rawUrl: string,
  deps: {
    ingestSocialUrl?: (req: {
      url: string;
      requestedData: ('profile' | 'posts' | 'metrics' | 'captions')[];
      maxPosts?: number;
    }) => Promise<SocialIngestionResult>;
    fetchFn?: typeof fetch;
  } = {},
): Promise<ProfileAuditResult> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      platform: 'unknown',
      status: 'unsupported',
      posts: [],
      coverageNote: 'No profile URL provided.',
      message: 'Please provide a YouTube, TikTok, or Instagram profile URL.',
    };
  }

  // 1. YouTube Channel (free, zero API key via official public Atom RSS feed)
  const ytParsed = parseYouTubeChannelUrl(trimmed);
  if (ytParsed) {
    const feed = await fetchYouTubeChannelFeed(trimmed, deps.fetchFn);
    if (!feed.ok) {
      return {
        ok: false,
        platform: 'youtube',
        status: 'error',
        profile: {
          handle: feed.handle,
          url: feed.channelUrl,
        },
        posts: [],
        coverageNote: 'Could not read YouTube channel RSS feed.',
        provider: 'youtube_rss',
        message: feed.error ?? 'Failed to fetch YouTube channel feed.',
      };
    }

    const posts: AuditPostInput[] = feed.videos.map((v) => ({
      id: v.videoId,
      title: v.title,
      caption: v.description,
      url: v.url,
      publishedAt: v.publishedAt,
      format: v.isShort ? 'short' : 'long-video',
      views: v.views,
      likes: v.likes,
    }));

    const stats = computeChannelAudit('youtube', posts);
    const rangeText = stats.dateRange ? ` (${stats.dateRange.earliest} to ${stats.dateRange.latest})` : '';
    return {
      ok: true,
      platform: 'youtube',
      status: posts.length > 0 ? 'success' : 'partial_success',
      profile: {
        name: feed.channelName,
        handle: feed.handle,
        url: feed.channelUrl,
      },
      stats,
      posts,
      provider: 'youtube_rss',
      coverageNote: `Based on the ${posts.length} most recent public YouTube videos${rangeText} via YouTube's public RSS feed (free, no API key).`,
      unavailableFields: [
        { field: 'profile.followerCount', reason: 'YouTube RSS does not expose subscriber count.' },
        { field: 'metrics.comments', reason: 'YouTube RSS does not expose comment counts.' },
      ],
    };
  }

  // 2. TikTok / Instagram Profile via our normalized social ingestion pipeline
  const socialParsed = parseSocialUrl(trimmed);
  if (socialParsed && (socialParsed.platform === 'tiktok' || socialParsed.platform === 'instagram')) {
    if (socialParsed.urlType !== 'profile') {
      return {
        ok: false,
        platform: socialParsed.platform,
        status: 'unsupported',
        posts: [],
        coverageNote: 'That looks like a single post URL rather than a profile URL.',
        message: `Paste a ${socialParsed.platform === 'tiktok' ? 'TikTok' : 'Instagram'} profile URL (e.g. ${
          socialParsed.platform === 'tiktok' ? 'https://www.tiktok.com/@username' : 'https://www.instagram.com/username/'
        }) to run Audit Profile, or use Remix Video for a single post.`,
      };
    }

    if (!deps.ingestSocialUrl) {
      return {
        ok: false,
        platform: socialParsed.platform,
        status: 'error',
        posts: [],
        coverageNote: 'Social ingestion service is not available.',
        message: 'Social connector service is unavailable in this environment.',
      };
    }

    const res = await deps.ingestSocialUrl({
      url: trimmed,
      requestedData: ['profile', 'posts', 'metrics', 'captions'],
      maxPosts: 15,
    });

    if (res.status !== 'success' && res.status !== 'partial_success') {
      return {
        ok: false,
        platform: socialParsed.platform,
        status: res.status === 'requires_authorization' ? 'requires_authorization' : 'error',
        posts: [],
        provider: res.provider,
        coverageNote: res.message ?? `Could not fetch ${socialParsed.platform} profile.`,
        message: res.message ?? `Could not fetch ${socialParsed.platform} profile.`,
      };
    }

    const posts: AuditPostInput[] = res.posts.map((p) => ({
      id: p.platformPostId,
      title: p.title,
      caption: p.caption,
      url: p.permalink,
      publishedAt: p.publishedAt,
      format: p.mediaType ?? 'unknown',
      views: p.metrics.views,
      likes: p.metrics.likes,
      comments: p.metrics.comments,
      shares: p.metrics.shares,
      saves: p.metrics.saves,
    }));

    const stats = computeChannelAudit(socialParsed.platform, posts);
    const rangeText = stats.dateRange ? ` (${stats.dateRange.earliest} to ${stats.dateRange.latest})` : '';
    const platformLabel = socialParsed.platform === 'tiktok' ? 'TikTok' : 'Instagram';
    const unavailable = res.profile?.provenance.unavailableFields ?? [];

    return {
      ok: true,
      platform: socialParsed.platform,
      status: res.status,
      profile: res.profile
        ? {
            name: res.profile.displayName ?? res.profile.username,
            handle: res.profile.username,
            url: res.profile.profileUrl,
            bio: res.profile.bio,
            followerCount: res.profile.followerCount,
            postCount: res.profile.postCount,
            isVerified: res.profile.isVerified,
          }
        : undefined,
      stats,
      posts,
      provider: res.provider,
      coverageNote: `Based on a sample of ${posts.length} recent public ${platformLabel} posts${rangeText} via ${res.provider ?? 'configured provider'}.`,
      unavailableFields: unavailable.length > 0 ? unavailable : undefined,
    };
  }

  return {
    ok: false,
    platform: 'unknown',
    status: 'unsupported',
    posts: [],
    coverageNote: 'Unsupported profile URL.',
    message: 'Paste a YouTube (@handle or /channel/UC...), TikTok (@username), or Instagram (instagram.com/username/) profile URL.',
  };
}
