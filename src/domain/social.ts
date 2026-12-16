export type SocialPlatform = 'tiktok' | 'instagram';
export type SocialUrlType = 'profile' | 'post';
export type SocialRequestedData = 'profile' | 'posts' | 'metrics' | 'captions';

export type SocialAccessMethod =
  | 'official_api'
  | 'licensed_provider'
  | 'public_oembed'
  | 'other_approved';

export type IngestionStatus =
  | 'success'
  | 'partial_success'
  | 'unsupported'
  | 'requires_authorization'
  | 'rate_limited'
  | 'not_found'
  | 'private_or_unavailable'
  | 'provider_error';

export interface SocialIngestionRequest {
  url: string;
  requestedData: SocialRequestedData[];
  /** Optional cap on profile posts fetched (defaults to 15). */
  maxPosts?: number;
}

export interface ConnectorCapabilities {
  profileData: boolean;
  postMetadata: boolean;
  metrics: boolean;
  captions: boolean;
  profilePostListing: boolean;
  pagination: boolean;
}

export interface UnavailableField {
  field: string;
  reason: string;
}

export interface DataProvenance {
  provider: string;
  accessMethod: SocialAccessMethod;
  sourceUrl: string;
  fetchedAt: string;
  availableFields: string[];
  unavailableFields: UnavailableField[];
}

export interface NormalizedProfile {
  platform: SocialPlatform;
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
  provenance: DataProvenance;
  fetchedAt: string;
}

export interface NormalizedPost {
  platform: SocialPlatform;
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
  metrics: {
    views?: number;
    likes?: number;
    comments?: number;
    shares?: number;
    saves?: number;
  };
  hashtags: string[];
  mentions: string[];
  provenance: DataProvenance;
  fetchedAt: string;
}

export interface SocialIngestionResult {
  jobId: string;
  status: IngestionStatus;
  platform?: SocialPlatform;
  urlType?: SocialUrlType;
  normalizedUrl?: string;
  provider?: string;
  accessMethod?: SocialAccessMethod;
  profile?: NormalizedProfile;
  post?: NormalizedPost;
  posts: NormalizedPost[];
  postsRetrieved: number;
  availableFields: string[];
  unavailableFields: UnavailableField[];
  message: string;
  fetchedAt: string;
}

export interface SocialKeyStatus {
  provider: 'scrapecreators';
  hasKey: boolean;
  source: 'keychain' | 'env' | 'none';
  masked?: string;
}
