import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSqliteStore, type SqliteStore } from '../../db/sqliteStore';
import { createScrapeCreatorsProvider } from '../connectors/providers/scrapeCreatorsProvider';
import { createTikTokOembedProvider } from '../connectors/providers/tiktokOembedProvider';
import { createSocialProviderRegistry } from '../connectors/registry';
import { createSocialRepository } from '../repositories/socialRepository';
import { createSocialIngestionService } from './socialIngestionService';

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('SocialIngestionService (TikTok & Instagram URL-to-Data Connectors)', () => {
  const stores: SqliteStore[] = [];
  afterEach(() => {
    while (stores.length > 0) stores.pop()?.close();
  });

  function makeHarness(opts: { apiKey?: string; fetchImpl: typeof fetch; now?: () => string }) {
    const store = createSqliteStore(':memory:', 'empty');
    stores.push(store);
    const repository = createSocialRepository(store.orm);
    const registry = createSocialProviderRegistry([
      createScrapeCreatorsProvider(() => opts.apiKey),
      createTikTokOembedProvider(),
    ]);
    const service = createSocialIngestionService({
      registry,
      repository,
      fetchImpl: opts.fetchImpl,
      now: opts.now ?? (() => '2026-12-16T09:00:00.000Z'),
    });
    return { store, repository, registry, service };
  }

  it('ingests a TikTok profile + paginated posts, persists in SQLite, and handles duplicate ingestion with metric snapshots', async () => {
    let callCount = 0;
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      callCount++;
      if (url.includes('/v1/tiktok/profile')) {
        return jsonRes({
          user: { id: 'u123', uniqueId: 'tech_id', nickname: 'Tech ID', signature: 'Daily AI tips #ai', verified: true },
          stats: { followerCount: 120000, followingCount: 50, heartCount: 1500000, videoCount: 84 },
        });
      }
      if (url.includes('/v3/tiktok/profile/videos')) {
        const views = callCount <= 3 ? 42000 : 48500;
        return jsonRes({
          aweme_list: [
            {
              aweme_id: '7499229683859426602',
              desc: '3 tools AI wajib coba #ai @creator',
              create_time: 1765000000,
              statistics: { play_count: views, digg_count: 2400, comment_count: 110, share_count: 300 },
              video: { duration: 45000 },
            },
          ],
          has_more: false,
        });
      }
      return jsonRes({}, 404);
    });

    let tick = 0;
    const times = ['2026-12-16T09:00:00.000Z', '2026-12-16T09:00:01.000Z', '2026-12-16T09:00:02.000Z', '2026-12-16T10:00:00.000Z', '2026-12-16T10:00:01.000Z', '2026-12-16T10:00:02.000Z'];
    const { service, repository } = makeHarness({
      apiKey: 'sc-test-key',
      fetchImpl: fetchMock,
      now: () => times[Math.min(tick++, times.length - 1)] ?? '2026-12-16T09:00:00.000Z',
    });

    const r1 = await service.ingestSocialUrl({
      url: 'https://www.tiktok.com/@tech_id?lang=id',
      requestedData: ['profile', 'posts', 'metrics'],
    });
    expect(r1.status).toBe('success');
    expect(r1.platform).toBe('tiktok');
    expect(r1.urlType).toBe('profile');
    expect(r1.provider).toBe('scrapecreators');
    expect(r1.profile?.followerCount).toBe(120000);
    expect(r1.postsRetrieved).toBe(1);
    expect(r1.posts[0]?.hashtags).toEqual(['ai']);
    expect(r1.posts[0]?.mentions).toEqual(['creator']);
    expect(r1.posts[0]?.provenance.accessMethod).toBe('licensed_provider');

    // Second ingestion of the same URL updates in place (no duplicate rows) and appends a new metric snapshot
    const r2 = await service.ingestSocialUrl({
      url: 'https://www.tiktok.com/@tech_id',
      requestedData: ['profile', 'posts', 'metrics'],
    });
    expect(r2.status).toBe('success');
    expect(repository.listProfiles()).toHaveLength(1);
    expect(repository.listPosts('tiktok', 'tech_id')).toHaveLength(1);
    const snapshots = repository.listMetricSnapshots('spost_tiktok_7499229683859426602');
    expect(snapshots).toHaveLength(2);
    expect(snapshots.map((s) => s.views).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([42000, 48500]);
    expect(repository.listJobs()).toHaveLength(2);
  });

  it('ingests Instagram profile and Reel URLs via ScrapeCreators with provenance and missing-field reporting', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('/v1/instagram/profile')) {
        return jsonRes({
          data: {
            user: {
              id: 'ig_99',
              username: 'sycacademy',
              full_name: 'SYC Academy',
              biography: 'Belajar konten konsisten',
              edge_followed_by: { count: 45200 },
              edge_follow: { count: 120 },
              edge_owner_to_timeline_media: { count: 310 },
              is_verified: false,
            },
          },
        });
      }
      if (url.includes('/v2/instagram/user/posts')) {
        return jsonRes({
          items: [
            {
              pk: '555',
              code: 'DOq6eV6iIgD',
              media_type: 2,
              caption: { text: 'Cara bikin hook 3 detik #reels' },
              play_count: 3400,
              like_count: 70,
              comment_count: 14,
              taken_at: 1765000000,
            },
          ],
        });
      }
      if (url.includes('/v1/instagram/post')) {
        return jsonRes({
          shortcode: 'DOq6eV6iIgD',
          is_video: true,
          owner: { id: 'ig_99', username: 'sycacademy' },
          caption: 'Cara bikin hook 3 detik #reels',
          video_play_count: 3400,
          like_count: 70,
          comment_count: 14,
        });
      }
      if (url.includes('/v2/instagram/media/transcript')) {
        return jsonRes({ transcripts: [{ text: 'Ini tiga detik pertama yang bikin orang berhenti scroll.' }] });
      }
      return jsonRes({}, 404);
    });

    const { service } = makeHarness({ apiKey: 'sc-test-key', fetchImpl: fetchMock });

    const profRes = await service.ingestSocialUrl({
      url: 'https://www.instagram.com/sycacademy/',
      requestedData: ['profile', 'posts', 'metrics'],
    });
    expect(profRes.status).toBe('success');
    expect(profRes.profile?.username).toBe('sycacademy');
    expect(profRes.postsRetrieved).toBe(1);
    expect(profRes.posts[0]?.metrics.views).toBe(3400);
    expect(profRes.posts[0]?.metrics.saves).toBeUndefined();

    const reelRes = await service.ingestSocialUrl({
      url: 'https://www.instagram.com/reel/DOq6eV6iIgD/?igsh=track',
      requestedData: ['posts', 'metrics', 'captions'],
    });
    expect(reelRes.status).toBe('partial_success'); // saves is honestly marked unavailable
    expect(reelRes.post?.transcript).toContain('tiga detik pertama');
    expect(reelRes.unavailableFields.some((u) => u.field === 'metrics.saves')).toBe(true);
  });

  it('falls back to TikTok public oEmbed with partial_success when no API key is configured, and returns requires_authorization for Instagram/TikTok profiles', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonRes({
        title: 'Kenapa kreator burnout #tips',
        author_unique_id: 'creator_id',
        thumbnail_url: 'https://p16.tiktokcdn.com/thumb.jpg',
        embed_product_id: '7499229683859426602',
      }),
    );

    const { service } = makeHarness({ apiKey: undefined, fetchImpl: fetchMock });

    // TikTok post -> falls back to public oEmbed with honest partial_success
    const ttPost = await service.ingestSocialUrl({
      url: 'https://www.tiktok.com/@creator_id/video/7499229683859426602',
      requestedData: ['posts', 'metrics', 'captions'],
    });
    expect(ttPost.status).toBe('partial_success');
    expect(ttPost.provider).toBe('tiktok_oembed');
    expect(ttPost.accessMethod).toBe('public_oembed');
    expect(ttPost.post?.caption).toContain('burnout');
    expect(ttPost.post?.metrics.views).toBeUndefined();
    expect(ttPost.unavailableFields.some((u) => u.field === 'metrics.views')).toBe(true);

    // TikTok profile without ScrapeCreators key -> capability mismatch -> requires_authorization
    const ttProf = await service.ingestSocialUrl({
      url: 'https://www.tiktok.com/@creator_id',
      requestedData: ['profile', 'posts'],
    });
    expect(ttProf.status).toBe('requires_authorization');

    // Instagram Reel without key -> requires_authorization
    const igReel = await service.ingestSocialUrl({
      url: 'https://www.instagram.com/reel/DOq6eV6iIgD/',
      requestedData: ['posts'],
    });
    expect(igReel.status).toBe('requires_authorization');
  });

  it('maps rate limits (429), auth failures (401), private accounts, and provider timeouts cleanly', async () => {
    const rateLimitedFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonRes({ error: 'Too many requests' }, 429));
    const h1 = makeHarness({ apiKey: 'sc-key', fetchImpl: rateLimitedFetch });
    const rl = await h1.service.ingestSocialUrl({ url: 'https://www.instagram.com/sycacademy/', requestedData: ['profile'] });
    expect(rl.status).toBe('rate_limited');
    expect(rateLimitedFetch).toHaveBeenCalledTimes(1); // Does not retry 429

    const authFailFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonRes({ error: 'Unauthorized' }, 401));
    const h2 = makeHarness({ apiKey: 'bad-key', fetchImpl: authFailFetch });
    const unauth = await h2.service.ingestSocialUrl({ url: 'https://www.instagram.com/sycacademy/', requestedData: ['profile'] });
    expect(unauth.status).toBe('requires_authorization');

    const privateFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonRes({ data: { user: { id: '1', username: 'private_user', is_private: true } } }),
    );
    const h3 = makeHarness({ apiKey: 'sc-key', fetchImpl: privateFetch });
    const priv = await h3.service.ingestSocialUrl({ url: 'https://www.instagram.com/private_user/', requestedData: ['profile', 'posts'] });
    expect(priv.status).toBe('private_or_unavailable');
    expect(priv.unavailableFields.some((u) => u.field === 'posts')).toBe(true);

    const timeoutFetch = vi.fn<typeof fetch>().mockRejectedValue(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    const h4 = makeHarness({ apiKey: 'sc-key', fetchImpl: timeoutFetch });
    const timedOut = await h4.service.ingestSocialUrl({ url: 'https://www.instagram.com/sycacademy/', requestedData: ['profile'] });
    expect(timedOut.status).toBe('provider_error');
    expect(timedOut.message).toContain('timed out');
  });

  it('rejects malformed or unsupported URLs honestly', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const { service } = makeHarness({ apiKey: 'sc-key', fetchImpl: fetchMock });
    const res = await service.ingestSocialUrl({ url: 'https://example.com/not-social', requestedData: ['profile'] });
    expect(res.status).toBe('unsupported');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
