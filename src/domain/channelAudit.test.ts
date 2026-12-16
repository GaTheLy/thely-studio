import { describe, expect, it } from 'vitest';
import { computeChannelAudit, type AuditPostInput } from './channelAudit';

describe('computeChannelAudit', () => {
  it('computes median, outlier multipliers, underperformers, cadence, and format breakdown', () => {
    const posts: AuditPostInput[] = [
      { id: '1', title: 'Normal video A', url: 'https://yt/1', publishedAt: '2026-12-01T10:00:00Z', format: 'long-video', views: 10_000, likes: 500, comments: 50 },
      { id: '2', title: 'Normal video B', url: 'https://yt/2', publishedAt: '2026-12-04T10:00:00Z', format: 'long-video', views: 12_000, likes: 600, comments: 60 },
      { id: '3', title: 'Viral outlier', url: 'https://yt/3', publishedAt: '2026-12-08T10:00:00Z', format: 'short', views: 40_000, likes: 2_500, comments: 150 },
      { id: '4', title: 'Low performer', url: 'https://yt/4', publishedAt: '2026-12-11T10:00:00Z', format: 'long-video', views: 3_000, likes: 120, comments: 10 },
      { id: '5', title: 'Mid video', url: 'https://yt/5', publishedAt: '2026-12-15T10:00:00Z', format: 'short', views: 10_000, likes: 450, comments: 30 },
    ];

    const stats = computeChannelAudit('youtube', posts);
    expect(stats.sampleSize).toBe(5);
    expect(stats.primaryMetric).toBe('views');
    expect(stats.views?.median).toBe(10_000);
    expect(stats.outliers[0]).toMatchObject({ id: '3', multiplier: 4, primaryValue: 40_000 });
    expect(stats.underperformers[0]).toMatchObject({ id: '4', multiplier: 0.3, primaryValue: 3_000 });
    expect(stats.dateRange).toEqual({ earliest: '2026-12-01', latest: '2026-12-15' });
    expect(stats.cadence.postsPerWeek).toBe(2.5);
    expect(stats.cadence.avgGapDays).toBe(3.5);
    expect(stats.formats).toEqual([
      { format: 'long-video', count: 3, medianPrimary: 10_000 },
      { format: 'short', count: 2, medianPrimary: 25_000 },
    ]);
  });

  it('falls back to likes when views are unavailable (e.g., Instagram carousels)', () => {
    const posts: AuditPostInput[] = [
      { id: 'ig1', caption: 'Carousel 1', url: 'https://ig/1', format: 'carousel', likes: 200 },
      { id: 'ig2', caption: 'Carousel 2', url: 'https://ig/2', format: 'carousel', likes: 600 },
      { id: 'ig3', caption: 'Carousel 3', url: 'https://ig/3', format: 'carousel', likes: 100 },
    ];
    const stats = computeChannelAudit('instagram', posts);
    expect(stats.primaryMetric).toBe('likes');
    expect(stats.views).toBeUndefined();
    expect(stats.likes?.median).toBe(200);
    expect(stats.outliers[0]).toMatchObject({ id: 'ig2', multiplier: 3 });
  });
});
