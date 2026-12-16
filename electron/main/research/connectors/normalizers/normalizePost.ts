import type { DataProvenance, NormalizedPost, SocialAccessMethod, SocialPlatform, UnavailableField } from '../types';

export interface RawPostInput {
  platform: SocialPlatform;
  provider: string;
  accessMethod: SocialAccessMethod;
  sourceUrl: string;
  fetchedAt: string;
  platformPostId: string;
  platformUserId?: string;
  username?: string;
  permalink: string;
  caption?: string;
  title?: string;
  transcript?: string;
  publishedAt?: string;
  mediaType?: 'video' | 'image' | 'carousel' | 'unknown';
  thumbnailUrl?: string;
  mediaUrl?: string;
  durationSeconds?: number;
  metrics?: {
    views?: unknown;
    likes?: unknown;
    comments?: unknown;
    shares?: unknown;
    saves?: unknown;
  };
  unavailableFields?: UnavailableField[];
}

function finiteNumber(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return undefined;
}

function cleanStr(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t.length > 0 ? t : undefined;
}

export function extractHashtags(text?: string): string[] {
  if (!text) return [];
  const matches = text.match(/#[\p{L}\p{N}_]+/gu) ?? [];
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))];
}

export function extractMentions(text?: string): string[] {
  if (!text) return [];
  const matches = text.match(/@[A-Za-z0-9._]+/g) ?? [];
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))];
}

/** Normalizes provider post output into canonical `NormalizedPost` with strict provenance (never fabricating 0). */
export function normalizePost(raw: RawPostInput): NormalizedPost {
  const caption = cleanStr(raw.caption);
  const title = cleanStr(raw.title);
  const transcript = cleanStr(raw.transcript);
  const username = cleanStr(raw.username)?.replace(/^@/, '');
  const platformUserId = cleanStr(raw.platformUserId);
  const publishedAt = cleanStr(raw.publishedAt);
  const thumbnailUrl = cleanStr(raw.thumbnailUrl);
  const mediaUrl = cleanStr(raw.mediaUrl);
  const durationSeconds = finiteNumber(raw.durationSeconds);

  const views = finiteNumber(raw.metrics?.views);
  const likes = finiteNumber(raw.metrics?.likes);
  const comments = finiteNumber(raw.metrics?.comments);
  const shares = finiteNumber(raw.metrics?.shares);
  const saves = finiteNumber(raw.metrics?.saves);

  const metrics: NormalizedPost['metrics'] = {
    ...(views !== undefined ? { views } : {}),
    ...(likes !== undefined ? { likes } : {}),
    ...(comments !== undefined ? { comments } : {}),
    ...(shares !== undefined ? { shares } : {}),
    ...(saves !== undefined ? { saves } : {}),
  };

  const availableFields: string[] = ['platformPostId', 'permalink'];
  if (platformUserId) availableFields.push('platformUserId');
  if (username) availableFields.push('username');
  if (caption) availableFields.push('caption');
  if (title) availableFields.push('title');
  if (transcript) availableFields.push('transcript');
  if (publishedAt) availableFields.push('publishedAt');
  if (raw.mediaType && raw.mediaType !== 'unknown') availableFields.push('mediaType');
  if (thumbnailUrl) availableFields.push('thumbnailUrl');
  if (durationSeconds !== undefined) availableFields.push('durationSeconds');
  if (views !== undefined) availableFields.push('metrics.views');
  if (likes !== undefined) availableFields.push('metrics.likes');
  if (comments !== undefined) availableFields.push('metrics.comments');
  if (shares !== undefined) availableFields.push('metrics.shares');
  if (saves !== undefined) availableFields.push('metrics.saves');

  const provenance: DataProvenance = {
    provider: raw.provider,
    accessMethod: raw.accessMethod,
    sourceUrl: raw.sourceUrl,
    fetchedAt: raw.fetchedAt,
    availableFields,
    unavailableFields: raw.unavailableFields ?? [],
  };

  const textForTags = [caption, title].filter(Boolean).join(' ');

  return {
    platform: raw.platform,
    platformPostId: raw.platformPostId,
    ...(platformUserId ? { platformUserId } : {}),
    ...(username ? { username } : {}),
    permalink: raw.permalink,
    ...(caption ? { caption } : {}),
    ...(title ? { title } : {}),
    ...(transcript ? { transcript } : {}),
    ...(publishedAt ? { publishedAt } : {}),
    mediaType: raw.mediaType ?? 'unknown',
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
    ...(mediaUrl ? { mediaUrl } : {}),
    ...(durationSeconds !== undefined ? { durationSeconds } : {}),
    metrics,
    hashtags: extractHashtags(textForTags),
    mentions: extractMentions(textForTags),
    provenance,
    fetchedAt: raw.fetchedAt,
  };
}
