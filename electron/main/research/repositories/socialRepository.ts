import { and, desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import * as schema from '../../db/schema';
import type { DrizzleDb } from '../../db/sqliteStore';
import type { NormalizedPost, NormalizedProfile, SocialIngestionResult, SocialPlatform } from '../connectors/types';

export interface SocialRepository {
  upsertProfile(profile: NormalizedProfile): string;
  upsertPost(post: NormalizedPost): string;
  appendMetricSnapshot(postRowId: string, post: NormalizedPost): string | null;
  recordJob(job: {
    id: string;
    url: string;
    startedAt: string;
    completedAt: string;
    result: SocialIngestionResult;
  }): void;
  getProfile(platform: SocialPlatform, username: string): NormalizedProfile | undefined;
  listProfiles(): NormalizedProfile[];
  listPosts(platform?: SocialPlatform, username?: string): NormalizedPost[];
  listMetricSnapshots(postRowId: string): {
    id: string;
    capturedAt: string;
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    saves: number | null;
    provider: string;
    accessMethod: string;
  }[];
  listJobs(limit?: number): { id: string; url: string; status: string; provider: string | null; postsRetrieved: number; completedAt: string }[];
}

export function createSocialRepository(orm: DrizzleDb): SocialRepository {
  return {
    upsertProfile(profile: NormalizedProfile): string {
      const normalizedUser = profile.username.toLowerCase();
      const id = `sprof_${profile.platform}_${normalizedUser}`;
      const data = JSON.stringify(profile);
      orm
        .insert(schema.socialProfiles)
        .values({
          id,
          platform: profile.platform,
          platformUserId: profile.platformUserId ?? null,
          username: normalizedUser,
          profileUrl: profile.profileUrl,
          provider: profile.provenance.provider,
          fetchedAt: profile.fetchedAt,
          data,
        })
        .onConflictDoUpdate({
          target: [schema.socialProfiles.platform, schema.socialProfiles.username],
          set: {
            platformUserId: profile.platformUserId ?? null,
            profileUrl: profile.profileUrl,
            provider: profile.provenance.provider,
            fetchedAt: profile.fetchedAt,
            data,
          },
        })
        .run();
      return id;
    },

    upsertPost(post: NormalizedPost): string {
      const postKey = post.platformPostId.trim() || post.permalink;
      const id = `spost_${post.platform}_${postKey}`;
      const normalizedUser = post.username ? post.username.toLowerCase() : null;
      const data = JSON.stringify(post);
      orm
        .insert(schema.socialPosts)
        .values({
          id,
          platform: post.platform,
          platformPostId: postKey,
          username: normalizedUser,
          permalink: post.permalink,
          publishedAt: post.publishedAt ?? null,
          provider: post.provenance.provider,
          fetchedAt: post.fetchedAt,
          data,
        })
        .onConflictDoUpdate({
          target: [schema.socialPosts.platform, schema.socialPosts.platformPostId],
          set: {
            username: normalizedUser,
            permalink: post.permalink,
            publishedAt: post.publishedAt ?? null,
            provider: post.provenance.provider,
            fetchedAt: post.fetchedAt,
            data,
          },
        })
        .run();
      return id;
    },

    appendMetricSnapshot(postRowId: string, post: NormalizedPost): string | null {
      const { views, likes, comments, shares, saves } = post.metrics;
      const hasAnyMetric =
        views !== undefined || likes !== undefined || comments !== undefined || shares !== undefined || saves !== undefined;
      if (!hasAnyMetric) return null;
      const id = `smet_${randomUUID().slice(0, 12)}`;
      orm
        .insert(schema.socialMetricSnapshots)
        .values({
          id,
          postId: postRowId,
          platform: post.platform,
          capturedAt: post.fetchedAt,
          views: views ?? null,
          likes: likes ?? null,
          comments: comments ?? null,
          shares: shares ?? null,
          saves: saves ?? null,
          provider: post.provenance.provider,
          accessMethod: post.provenance.accessMethod,
        })
        .run();
      return id;
    },

    recordJob({ id, url, startedAt, completedAt, result }) {
      orm
        .insert(schema.socialIngestionJobs)
        .values({
          id,
          url,
          platform: result.platform ?? null,
          urlType: result.urlType ?? null,
          provider: result.provider ?? null,
          accessMethod: result.accessMethod ?? null,
          status: result.status,
          postsRetrieved: result.postsRetrieved,
          message: result.message,
          startedAt,
          completedAt,
          data: JSON.stringify(result),
        })
        .onConflictDoUpdate({
          target: schema.socialIngestionJobs.id,
          set: {
            status: result.status,
            postsRetrieved: result.postsRetrieved,
            message: result.message,
            completedAt,
            data: JSON.stringify(result),
          },
        })
        .run();
    },

    getProfile(platform, username) {
      const rows = orm
        .select({ data: schema.socialProfiles.data })
        .from(schema.socialProfiles)
        .where(and(eq(schema.socialProfiles.platform, platform), eq(schema.socialProfiles.username, username.toLowerCase())))
        .all();
      const first = rows[0];
      return first ? (JSON.parse(first.data) as NormalizedProfile) : undefined;
    },

    listProfiles() {
      return orm
        .select({ data: schema.socialProfiles.data })
        .from(schema.socialProfiles)
        .orderBy(desc(schema.socialProfiles.fetchedAt))
        .all()
        .map((r) => JSON.parse(r.data) as NormalizedProfile);
    },

    listPosts(platform, username) {
      const conds = [];
      if (platform) conds.push(eq(schema.socialPosts.platform, platform));
      if (username) conds.push(eq(schema.socialPosts.username, username.toLowerCase()));
      const query = orm.select({ data: schema.socialPosts.data }).from(schema.socialPosts);
      const rows = (conds.length > 0 ? query.where(and(...conds)) : query)
        .orderBy(desc(schema.socialPosts.fetchedAt))
        .all();
      return rows.map((r) => JSON.parse(r.data) as NormalizedPost);
    },

    listMetricSnapshots(postRowId) {
      return orm
        .select({
          id: schema.socialMetricSnapshots.id,
          capturedAt: schema.socialMetricSnapshots.capturedAt,
          views: schema.socialMetricSnapshots.views,
          likes: schema.socialMetricSnapshots.likes,
          comments: schema.socialMetricSnapshots.comments,
          shares: schema.socialMetricSnapshots.shares,
          saves: schema.socialMetricSnapshots.saves,
          provider: schema.socialMetricSnapshots.provider,
          accessMethod: schema.socialMetricSnapshots.accessMethod,
        })
        .from(schema.socialMetricSnapshots)
        .where(eq(schema.socialMetricSnapshots.postId, postRowId))
        .orderBy(desc(schema.socialMetricSnapshots.capturedAt))
        .all();
    },

    listJobs(limit = 20) {
      return orm
        .select({
          id: schema.socialIngestionJobs.id,
          url: schema.socialIngestionJobs.url,
          status: schema.socialIngestionJobs.status,
          provider: schema.socialIngestionJobs.provider,
          postsRetrieved: schema.socialIngestionJobs.postsRetrieved,
          completedAt: schema.socialIngestionJobs.completedAt,
        })
        .from(schema.socialIngestionJobs)
        .orderBy(desc(schema.socialIngestionJobs.startedAt))
        .limit(limit)
        .all();
    },
  };
}
