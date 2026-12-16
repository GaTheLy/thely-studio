/**
 * Pure deterministic analytics for "Audit Profile" (Bedah Channel).
 * Computes median, outlier multipliers, underperformers, cadence, and format
 * breakdown across YouTube, TikTok, and Instagram so the AI agent never invents stats.
 */

export type AuditPlatform = 'youtube' | 'tiktok' | 'instagram';

export interface AuditPostInput {
  id: string;
  title?: string;
  caption?: string;
  url: string;
  publishedAt?: string;
  format: 'long-video' | 'short' | 'video' | 'carousel' | 'image' | 'unknown';
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  saves?: number;
}

export interface AuditMetricSummary {
  count: number;
  median: number;
  average: number;
  min: number;
  max: number;
}

export interface AuditRankedPost {
  id: string;
  label: string;
  url: string;
  publishedAt?: string;
  format: AuditPostInput['format'];
  primaryMetric: 'views' | 'likes';
  primaryValue: number;
  multiplier: number;
  views?: number;
  likes?: number;
  comments?: number;
}

export interface AuditFormatStat {
  format: AuditPostInput['format'];
  count: number;
  medianPrimary?: number;
}

export interface AuditCadence {
  datedPosts: number;
  postsPerWeek?: number;
  avgGapDays?: number;
  busiestDay?: string;
}

export interface ChannelAuditStats {
  platform: AuditPlatform;
  sampleSize: number;
  dateRange?: { earliest: string; latest: string };
  primaryMetric: 'views' | 'likes' | 'none';
  views?: AuditMetricSummary;
  likes?: AuditMetricSummary;
  comments?: AuditMetricSummary;
  avgEngagementRatePct?: number;
  outliers: AuditRankedPost[];
  underperformers: AuditRankedPost[];
  cadence: AuditCadence;
  formats: AuditFormatStat[];
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function summarizeMetric(values: number[]): AuditMetricSummary | undefined {
  if (values.length === 0) return undefined;
  const sum = values.reduce((a, b) => a + b, 0);
  return {
    count: values.length,
    median: Math.round(median(values)),
    average: Math.round(sum / values.length),
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

function postLabel(post: AuditPostInput): string {
  const raw = (post.title ?? post.caption ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return post.id;
  return raw.length > 90 ? `${raw.slice(0, 89).trimEnd()}…` : raw;
}

function parseTimestamp(iso?: string): number | undefined {
  if (!iso) return undefined;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : undefined;
}

export function computeChannelAudit(platform: AuditPlatform, posts: AuditPostInput[]): ChannelAuditStats {
  const viewVals = posts.map((p) => p.views).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const likeVals = posts.map((p) => p.likes).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const commentVals = posts.map((p) => p.comments).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  const views = summarizeMetric(viewVals);
  const likes = summarizeMetric(likeVals);
  const comments = summarizeMetric(commentVals);

  // Prefer views as primary ranking metric when at least half of sampled posts expose views;
  // otherwise fall back to likes (common on Instagram carousels/images).
  const primaryMetric: 'views' | 'likes' | 'none' =
    views && views.count >= Math.max(1, Math.ceil(posts.length * 0.4))
      ? 'views'
      : likes && likes.count > 0
        ? 'likes'
        : 'none';

  const primaryMedian = primaryMetric === 'views' ? (views?.median ?? 0) : primaryMetric === 'likes' ? (likes?.median ?? 0) : 0;

  const ranked: AuditRankedPost[] = [];
  if (primaryMetric !== 'none' && primaryMedian > 0) {
    for (const p of posts) {
      const val = primaryMetric === 'views' ? p.views : p.likes;
      if (typeof val !== 'number' || !Number.isFinite(val)) continue;
      ranked.push({
        id: p.id,
        label: postLabel(p),
        url: p.url,
        publishedAt: p.publishedAt,
        format: p.format,
        primaryMetric,
        primaryValue: val,
        multiplier: Math.round((val / primaryMedian) * 10) / 10,
        views: p.views,
        likes: p.likes,
        comments: p.comments,
      });
    }
    ranked.sort((a, b) => b.primaryValue - a.primaryValue);
  }

  const outliers = ranked.slice(0, 3);
  const outlierIds = new Set(outliers.map((o) => o.id));
  const underperformers = [...ranked]
    .reverse()
    .filter((p) => !outlierIds.has(p.id))
    .slice(0, 3);

  // Engagement rate across posts that have both views > 0 and likes.
  const erSamples: number[] = [];
  for (const p of posts) {
    if (typeof p.views === 'number' && p.views > 0 && typeof p.likes === 'number') {
      const interactions = p.likes + (p.comments ?? 0);
      erSamples.push((interactions / p.views) * 100);
    }
  }
  const avgEngagementRatePct =
    erSamples.length > 0
      ? Math.round((erSamples.reduce((a, b) => a + b, 0) / erSamples.length) * 100) / 100
      : undefined;

  // Date range & posting cadence
  const dated = posts
    .map((p) => ({ iso: p.publishedAt ?? '', ms: parseTimestamp(p.publishedAt) }))
    .filter((d): d is { iso: string; ms: number } => d.ms !== undefined)
    .sort((a, b) => a.ms - b.ms);

  const dateRange =
    dated.length > 0
      ? {
          earliest: dated[0]?.iso.slice(0, 10) ?? '',
          latest: dated[dated.length - 1]?.iso.slice(0, 10) ?? '',
        }
      : undefined;

  let postsPerWeek: number | undefined;
  let avgGapDays: number | undefined;
  let busiestDay: string | undefined;

  if (dated.length >= 2) {
    const firstMs = dated[0]?.ms ?? 0;
    const lastMs = dated[dated.length - 1]?.ms ?? 0;
    const spanDays = Math.max(1, (lastMs - firstMs) / (1000 * 60 * 60 * 24));
    postsPerWeek = Math.round((dated.length / (spanDays / 7)) * 10) / 10;
    avgGapDays = Math.round((spanDays / (dated.length - 1)) * 10) / 10;
  }

  if (dated.length >= 3) {
    const dayCounts = new Map<number, number>();
    for (const d of dated) {
      const dow = new Date(d.ms).getUTCDay();
      dayCounts.set(dow, (dayCounts.get(dow) ?? 0) + 1);
    }
    let bestDow = 0;
    let bestCount = -1;
    for (const [dow, c] of dayCounts) {
      if (c > bestCount) {
        bestCount = c;
        bestDow = dow;
      }
    }
    busiestDay = WEEKDAYS[bestDow];
  }

  // Format breakdown
  const byFormat = new Map<AuditPostInput['format'], number[]>();
  const formatCounts = new Map<AuditPostInput['format'], number>();
  for (const p of posts) {
    formatCounts.set(p.format, (formatCounts.get(p.format) ?? 0) + 1);
    const val = primaryMetric === 'views' ? p.views : primaryMetric === 'likes' ? p.likes : undefined;
    if (typeof val === 'number' && Number.isFinite(val)) {
      const list = byFormat.get(p.format) ?? [];
      list.push(val);
      byFormat.set(p.format, list);
    }
  }
  const formats: AuditFormatStat[] = [...formatCounts.entries()]
    .map(([format, count]) => {
      const vals = byFormat.get(format);
      return {
        format,
        count,
        medianPrimary: vals && vals.length > 0 ? Math.round(median(vals)) : undefined,
      };
    })
    .sort((a, b) => b.count - a.count);

  return {
    platform,
    sampleSize: posts.length,
    dateRange,
    primaryMetric,
    views,
    likes,
    comments,
    avgEngagementRatePct,
    outliers,
    underperformers,
    cadence: {
      datedPosts: dated.length,
      postsPerWeek,
      avgGapDays,
      busiestDay,
    },
    formats,
  };
}
