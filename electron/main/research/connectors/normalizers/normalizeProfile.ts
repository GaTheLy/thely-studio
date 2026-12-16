import type { DataProvenance, NormalizedProfile, SocialAccessMethod, SocialPlatform, UnavailableField } from '../types';

export interface RawProfileInput {
  platform: SocialPlatform;
  provider: string;
  accessMethod: SocialAccessMethod;
  sourceUrl: string;
  fetchedAt: string;
  platformUserId?: string;
  username: string;
  displayName?: string;
  bio?: string;
  profileImageUrl?: string;
  profileUrl: string;
  followerCount?: number;
  followingCount?: number;
  totalLikes?: number;
  postCount?: number;
  isVerified?: boolean;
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

/** Normalizes provider profile output into canonical `NormalizedProfile` with strict provenance (never fabricating 0). */
export function normalizeProfile(raw: RawProfileInput): NormalizedProfile {
  const followerCount = finiteNumber(raw.followerCount);
  const followingCount = finiteNumber(raw.followingCount);
  const totalLikes = finiteNumber(raw.totalLikes);
  const postCount = finiteNumber(raw.postCount);
  const displayName = cleanStr(raw.displayName);
  const bio = cleanStr(raw.bio);
  const profileImageUrl = cleanStr(raw.profileImageUrl);
  const platformUserId = cleanStr(raw.platformUserId);

  const availableFields: string[] = ['username', 'profileUrl'];
  if (platformUserId) availableFields.push('platformUserId');
  if (displayName) availableFields.push('displayName');
  if (bio) availableFields.push('bio');
  if (profileImageUrl) availableFields.push('profileImageUrl');
  if (followerCount !== undefined) availableFields.push('followerCount');
  if (followingCount !== undefined) availableFields.push('followingCount');
  if (totalLikes !== undefined) availableFields.push('totalLikes');
  if (postCount !== undefined) availableFields.push('postCount');
  if (typeof raw.isVerified === 'boolean') availableFields.push('isVerified');

  const provenance: DataProvenance = {
    provider: raw.provider,
    accessMethod: raw.accessMethod,
    sourceUrl: raw.sourceUrl,
    fetchedAt: raw.fetchedAt,
    availableFields,
    unavailableFields: raw.unavailableFields ?? [],
  };

  return {
    platform: raw.platform,
    ...(platformUserId ? { platformUserId } : {}),
    username: raw.username.replace(/^@/, '').trim(),
    ...(displayName ? { displayName } : {}),
    ...(bio ? { bio } : {}),
    ...(profileImageUrl ? { profileImageUrl } : {}),
    profileUrl: raw.profileUrl,
    ...(followerCount !== undefined ? { followerCount } : {}),
    ...(followingCount !== undefined ? { followingCount } : {}),
    ...(totalLikes !== undefined ? { totalLikes } : {}),
    ...(postCount !== undefined ? { postCount } : {}),
    ...(typeof raw.isVerified === 'boolean' ? { isVerified: raw.isVerified } : {}),
    provenance,
    fetchedAt: raw.fetchedAt,
  };
}
