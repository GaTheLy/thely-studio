import type {
  ConnectorCapabilities,
  IngestionStatus,
  NormalizedPost,
  NormalizedProfile,
  SocialAccessMethod,
  SocialPlatform,
  SocialRequestedData,
  SocialUrlType,
  UnavailableField,
} from '../../../../src/domain/social';

export type {
  ConnectorCapabilities,
  DataProvenance,
  IngestionStatus,
  NormalizedPost,
  NormalizedProfile,
  SocialAccessMethod,
  SocialIngestionRequest,
  SocialIngestionResult,
  SocialPlatform,
  SocialRequestedData,
  SocialUrlType,
  UnavailableField,
} from '../../../../src/domain/social';

export interface ParsedSocialUrl {
  platform: SocialPlatform;
  urlType: SocialUrlType;
  normalizedUrl: string;
  originalUrl: string;
  username?: string;
  postId?: string;
  isShortLink?: boolean;
}

export interface ProviderFetchContext {
  parsed: ParsedSocialUrl;
  requestedData: SocialRequestedData[];
  maxPosts: number;
  fetchImpl: typeof fetch;
  now: () => string;
}

export interface ProviderFetchOutput {
  status: IngestionStatus;
  provider: string;
  accessMethod: SocialAccessMethod;
  profile?: NormalizedProfile;
  post?: NormalizedPost;
  posts?: NormalizedPost[];
  availableFields: string[];
  unavailableFields: UnavailableField[];
  message: string;
}

export interface SocialMediaProvider {
  readonly id: string;
  readonly displayName: string;
  readonly platforms: readonly SocialPlatform[];
  readonly accessMethod: SocialAccessMethod;
  readonly priority: number;
  isConfigured(): boolean;
  capabilities(platform: SocialPlatform): ConnectorCapabilities;
  supports(platform: SocialPlatform, urlType: SocialUrlType): boolean;
  fetch(ctx: ProviderFetchContext): Promise<ProviderFetchOutput>;
}
