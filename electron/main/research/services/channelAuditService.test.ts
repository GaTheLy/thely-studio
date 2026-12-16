import { describe, expect, it } from 'vitest';
import type { SocialIngestionResult } from '../../../../src/domain/social';
import { runProfileAudit } from './channelAuditService';

describe('channelAuditService', () => {
  it('audits a YouTube channel via RSS and computes deterministic stats', async () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
      <author><name>Creator Lab</name></author>
      <entry>
        <yt:videoId>a1</yt:videoId>
        <title>Routine A</title>
        <link rel="alternate" href="https://www.youtube.com/watch?v=a1"/>
        <published>2026-12-01T10:00:00Z</published>
        <media:group><media:community><media:statistics views="10000"/></media:community></media:group>
      </entry>
      <entry>
        <yt:videoId>a2</yt:videoId>
        <title>Breakout Hook</title>
        <link rel="alternate" href="https://www.youtube.com/watch?v=a2"/>
        <published>2026-12-08T10:00:00Z</published>
        <media:group><media:community><media:statistics views="35000"/></media:community></media:group>
      </entry>
      <entry>
        <yt:videoId>a3</yt:videoId>
        <title>Slow Clip</title>
        <link rel="alternate" href="https://www.youtube.com/shorts/a3"/>
        <published>2026-12-15T10:00:00Z</published>
        <media:group><media:community><media:statistics views="5000"/></media:community></media:group>
      </entry>
    </feed>`;

    const fakeFetch = (async () => new Response(sampleXml, { status: 200 })) as unknown as typeof fetch;
    const res = await runProfileAudit('https://www.youtube.com/channel/UC1234567890abcdef', { fetchFn: fakeFetch });

    expect(res.ok).toBe(true);
    expect(res.platform).toBe('youtube');
    expect(res.profile?.name).toBe('Creator Lab');
    expect(res.stats?.views?.median).toBe(10_000);
    expect(res.stats?.outliers[0]?.multiplier).toBe(3.5);
    expect(res.coverageNote).toContain('3 most recent public YouTube videos');
  });

  it('audits an Instagram profile using the normalized social ingestion pipeline', async () => {
    const mockIngest = async (): Promise<SocialIngestionResult> => ({
      jobId: 'job-test-1',
      status: 'success',
      platform: 'instagram',
      urlType: 'profile',
      normalizedUrl: 'https://www.instagram.com/sycacademy/',
      provider: 'scrapecreators',
      accessMethod: 'licensed_provider',
      postsRetrieved: 2,
      availableFields: ['profile.username', 'posts', 'metrics.likes'],
      unavailableFields: [],
      message: 'Fetched 2 posts.',
      fetchedAt: '2026-12-16T00:00:00Z',
      profile: {
        platform: 'instagram',
        username: 'sycacademy',
        displayName: 'SYC Academy',
        profileUrl: 'https://www.instagram.com/sycacademy/',
        followerCount: 24_500,
        fetchedAt: '2026-12-16T00:00:00Z',
        provenance: {
          provider: 'scrapecreators',
          accessMethod: 'licensed_provider',
          sourceUrl: 'https://www.instagram.com/sycacademy/',
          fetchedAt: '2026-12-16T00:00:00Z',
          availableFields: ['profile.username', 'posts'],
          unavailableFields: [],
        },
      },
      posts: [
        {
          platform: 'instagram',
          platformPostId: 'p1',
          permalink: 'https://www.instagram.com/p/p1/',
          caption: 'IG Series update',
          mediaType: 'carousel',
          publishedAt: '2026-12-05T10:00:00Z',
          metrics: { likes: 554, comments: 44 },
          hashtags: [],
          mentions: [],
          fetchedAt: '2026-12-16T00:00:00Z',
          provenance: {
            provider: 'scrapecreators',
            accessMethod: 'licensed_provider',
            sourceUrl: 'https://www.instagram.com/p/p1/',
            fetchedAt: '2026-12-16T00:00:00Z',
            availableFields: ['metrics.likes'],
            unavailableFields: [],
          },
        },
        {
          platform: 'instagram',
          platformPostId: 'p2',
          permalink: 'https://www.instagram.com/reel/p2/',
          caption: 'Event teaser',
          mediaType: 'video',
          publishedAt: '2026-12-10T10:00:00Z',
          metrics: { views: 3400, likes: 70, comments: 5 },
          hashtags: [],
          mentions: [],
          fetchedAt: '2026-12-16T00:00:00Z',
          provenance: {
            provider: 'scrapecreators',
            accessMethod: 'licensed_provider',
            sourceUrl: 'https://www.instagram.com/reel/p2/',
            fetchedAt: '2026-12-16T00:00:00Z',
            availableFields: ['metrics.views', 'metrics.likes'],
            unavailableFields: [],
          },
        },
      ],
    });

    const res = await runProfileAudit('https://www.instagram.com/sycacademy/', { ingestSocialUrl: mockIngest });
    expect(res.ok).toBe(true);
    expect(res.platform).toBe('instagram');
    expect(res.profile?.followerCount).toBe(24_500);
    expect(res.stats?.sampleSize).toBe(2);
    expect(res.coverageNote).toContain('2 recent public Instagram posts');
  });

  it('rejects a single TikTok post URL and guides user to profile URL or Remix', async () => {
    const res = await runProfileAudit('https://www.tiktok.com/@creator/video/1234567890');
    expect(res.ok).toBe(false);
    expect(res.status).toBe('unsupported');
    expect(res.message).toContain('profile URL');
  });
});
