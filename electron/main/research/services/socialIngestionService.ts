import { randomUUID } from 'node:crypto';
import type { SocialProviderRegistry } from '../connectors/registry';
import type {
  ProviderFetchOutput,
  SocialIngestionRequest,
  SocialIngestionResult,
  SocialRequestedData,
} from '../connectors/types';
import { parseSocialUrl, resolveShortSocialUrl } from '../connectors/urlParser';
import type { SocialRepository } from '../repositories/socialRepository';

export interface SocialIngestionServiceOptions {
  registry: SocialProviderRegistry;
  repository?: SocialRepository;
  fetchImpl?: typeof fetch;
  now?: () => string;
}

export interface SocialIngestionService {
  ingestSocialUrl(request: SocialIngestionRequest): Promise<SocialIngestionResult>;
}

const DEFAULT_REQUESTED: SocialRequestedData[] = ['profile', 'posts', 'metrics', 'captions'];

/**
 * Single entry point for TikTok and Instagram URL-to-data ingestion.
 * Validates URL -> detects platform & type -> resolves short links -> selects capability-matched provider
 * -> fetches & normalizes -> persists profile/posts/metric snapshots/job in SQLite -> returns structured result.
 */
export function createSocialIngestionService(opts: SocialIngestionServiceOptions): SocialIngestionService {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const now = opts.now ?? (() => new Date().toISOString());

  return {
    async ingestSocialUrl(request: SocialIngestionRequest): Promise<SocialIngestionResult> {
      const jobId = `sjob_${randomUUID().slice(0, 12)}`;
      const startedAt = now();
      const rawUrl = (request.url ?? '').trim();
      const requestedData = request.requestedData?.length ? request.requestedData : DEFAULT_REQUESTED;
      const maxPosts = Math.min(Math.max(request.maxPosts ?? 15, 1), 30);

      const finish = (result: SocialIngestionResult): SocialIngestionResult => {
        opts.repository?.recordJob({
          id: jobId,
          url: rawUrl,
          startedAt,
          completedAt: now(),
          result,
        });
        return result;
      };

      const initialParsed = parseSocialUrl(rawUrl);
      if (!initialParsed) {
        return finish({
          jobId,
          status: 'unsupported',
          posts: [],
          postsRetrieved: 0,
          availableFields: [],
          unavailableFields: [{ field: 'url', reason: 'URL is not a recognized public TikTok or Instagram profile/post link.' }],
          message: 'Paste a valid TikTok or Instagram profile/post URL (e.g., tiktok.com/@user, instagram.com/user/, or instagram.com/reel/...).',
          fetchedAt: now(),
        });
      }

      const parsed = await resolveShortSocialUrl(initialParsed, fetchImpl);
      const candidates = opts.registry.select(parsed.platform, parsed.urlType);
      if (candidates.length === 0) {
        return finish({
          jobId,
          status: 'unsupported',
          platform: parsed.platform,
          urlType: parsed.urlType,
          normalizedUrl: parsed.normalizedUrl,
          posts: [],
          postsRetrieved: 0,
          availableFields: [],
          unavailableFields: [{ field: 'all', reason: `No provider registered for ${parsed.platform} ${parsed.urlType} URLs.` }],
          message: `No provider supports ${parsed.platform} ${parsed.urlType} URLs yet.`,
          fetchedAt: now(),
        });
      }

      const configured = candidates.filter((p) => p.isConfigured());
      if (configured.length === 0) {
        const primary = candidates[0];
        return finish({
          jobId,
          status: 'requires_authorization',
          platform: parsed.platform,
          urlType: parsed.urlType,
          normalizedUrl: parsed.normalizedUrl,
          provider: primary?.id,
          accessMethod: primary?.accessMethod,
          posts: [],
          postsRetrieved: 0,
          availableFields: [],
          unavailableFields: [
            {
              field: 'all',
              reason: `No configured provider for ${parsed.platform} ${parsed.urlType} URLs. Add a ScrapeCreators API key in Workspace › Setup (100 free credits on signup).`,
            },
          ],
          message: `Connect a ScrapeCreators API key in Workspace › Setup to analyze ${parsed.platform === 'instagram' ? 'Instagram' : 'TikTok'} ${parsed.urlType} URLs.`,
          fetchedAt: now(),
        });
      }

      let lastOutput: ProviderFetchOutput | undefined;
      for (const provider of configured) {
        const out = await provider.fetch({
          parsed,
          requestedData,
          maxPosts,
          fetchImpl,
          now,
        });
        lastOutput = out;
        // Stop on success, partial_success, or permanent platform statuses (not_found / private / rate_limited / requires_authorization)
        if (out.status !== 'provider_error') break;
      }

      const final = lastOutput;
      if (!final) {
        return finish({
          jobId,
          status: 'provider_error',
          platform: parsed.platform,
          urlType: parsed.urlType,
          normalizedUrl: parsed.normalizedUrl,
          posts: [],
          postsRetrieved: 0,
          availableFields: [],
          unavailableFields: [{ field: 'all', reason: 'No provider produced a response.' }],
          message: 'No provider produced a response.',
          fetchedAt: now(),
        });
      }
      const posts = final.posts ?? (final.post ? [final.post] : []);

      // Persist normalized entities and historical metric snapshots in SQLite
      if (opts.repository) {
        if (final.profile) {
          opts.repository.upsertProfile(final.profile);
        }
        for (const p of posts) {
          const postRowId = opts.repository.upsertPost(p);
          opts.repository.appendMetricSnapshot(postRowId, p);
        }
      }

      return finish({
        jobId,
        status: final.status,
        platform: parsed.platform,
        urlType: parsed.urlType,
        normalizedUrl: parsed.normalizedUrl,
        provider: final.provider,
        accessMethod: final.accessMethod,
        ...(final.profile ? { profile: final.profile } : {}),
        ...(final.post ? { post: final.post } : {}),
        posts,
        postsRetrieved: posts.length,
        availableFields: final.availableFields,
        unavailableFields: final.unavailableFields,
        message: final.message,
        fetchedAt: now(),
      });
    },
  };
}
