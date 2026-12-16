import type { SocialMediaProvider, SocialPlatform, SocialUrlType } from './types';

export interface SocialProviderRegistry {
  all(): SocialMediaProvider[];
  /** Returns providers supporting `(platform, urlType)` sorted by configured first, then lowest priority number. */
  select(platform: SocialPlatform, urlType: SocialUrlType): SocialMediaProvider[];
}

export function createSocialProviderRegistry(providers: SocialMediaProvider[]): SocialProviderRegistry {
  return {
    all: () => [...providers],
    select(platform, urlType) {
      return providers
        .filter((p) => p.supports(platform, urlType))
        .sort((a, b) => {
          const confDiff = Number(b.isConfigured()) - Number(a.isConfigured());
          if (confDiff !== 0) return confDiff;
          return a.priority - b.priority;
        });
    },
  };
}
