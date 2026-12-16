# Implementation Plan — TikTok + Instagram URL-to-Data Connectors

**Date:** 16 December 2026  
**Branch:** `feat-social-url-connectors`  
**Stack:** Existing Electron + React + TypeScript + SQLite (Drizzle) + macOS Keychain (`safeStorage`)

---

## 1. Provider Evaluation, Capabilities & Costs

| Platform | Provider | Access Method | Profile URL | Post/Reel URL | Metrics | Captions / Transcript | Cost & Credentials |
|---|---|---|---|---|---|---|---|
| **TikTok** | **ScrapeCreators** (Primary) | `licensed_provider` | `GET /v1/tiktok/profile` + `GET /v3/tiktok/profile/videos` (paginated) | `GET /v2/tiktok/video?get_transcript=true` | Views, likes, comments, shares | Native captions when available | **100 free credits** (no card); prepaid packs from $47 / 25k credits (never expire). Key encrypted in macOS Keychain (`SCRAPECREATORS_API_KEY` or Setup UI). |
| **TikTok** | **TikTok Public oEmbed** (Zero-key fallback) | `public_oembed` | Unsupported (`requires_authorization` / `unsupported`) | `GET https://www.tiktok.com/oembed` (`partial_success`: title/caption + author + thumbnail only) | Unavailable (honestly reported) | Unavailable | Free, zero key. |
| **TikTok** | **TikTok Display API** | `official_api` | Own authorized account only (cannot resolve arbitrary pasted URLs; requires TikTok App Review) | Own authorized videos only | Limited | Unavailable | Free, requires registered TikTok Developer App + OAuth. |
| **Instagram** | **ScrapeCreators** (Primary) | `licensed_provider` | `GET /v1/instagram/profile` + `GET /v2/instagram/user/posts?require_play_counts=true` (paginated) | `GET /v1/instagram/post` + optional `GET /v2/instagram/media/transcript` | Views/plays, likes, comments | Caption + transcript when available | Same single ScrapeCreators key in macOS Keychain. |
| **Instagram** | **Meta Instagram Graph / oEmbed** | `official_api` | Own Business/Creator account only (cannot resolve arbitrary pasted URLs; requires Meta App Review + app token for oEmbed) | Public post embed only with Meta App Access Token | Own account only | Caption only | Free, requires Meta Developer App + Business verification. |

> **Why not Supadata as primary?** Supadata only supports video-level transcripts (`GET /v1/transcript`) and does **not** support TikTok or Instagram profile lookups or post listings.  
> **Why not TikTok Research API?** Strictly restricted by TikTok to accredited academic / non-profit public-interest researchers; commercial and creator apps are explicitly ineligible.  
> **Zero manual MP4 upload:** Strictly URL-to-data only. When no licensed provider key is configured, TikTok post URLs fall back honestly to `public_oembed` (`partial_success` with explicit `unavailableFields`), while TikTok profiles and Instagram URLs return `requires_authorization` with a clear actionable message pointing to **Workspace › Setup › Social Data Key**.

---

## 2. File & Architecture Plan

### A. Connector Layer (`electron/main/research/connectors/`)
- `types.ts` — Canonical `SocialIngestionRequest`, `ParsedSocialUrl`, `ConnectorCapabilities`, `DataProvenance`, `NormalizedProfile`, `NormalizedPost`, `IngestionStatus`, `SocialIngestionResult`, `SocialMediaProvider`.
- `urlParser.ts` — Pure parser & normalizer for TikTok (`/@user`, `/@user/video/:id`, `vm.tiktok.com`, `vt.tiktok.com`) and Instagram (`/user/`, `/p/:code/`, `/reel/:code/`, `/reels/:code/`), stripping tracking params (`si`, `igshid`, `is_from_webapp`, `utm_*`), rejecting malformed/private/unrelated URLs (reusing SSRF-safe `safeHttpUrl`), and optional short-link redirect resolution (`vm.tiktok.com` / `vt.tiktok.com`).
- `normalizers/normalizeProfile.ts` & `normalizers/normalizePost.ts` — Strict normalizers that keep missing fields `undefined` (never `0`), extract `#hashtags` and `@mentions`, and populate exact `availableFields` & `unavailableFields` provenance.
- `providers/scrapeCreatorsProvider.ts` — Real HTTP integration for both TikTok and Instagram (profiles + paginated posts + individual posts/Reels + transcripts) using `x-api-key` from Keychain, with bounded timeout (`12s`), retry on transient `5xx`, no retry on `401`/`404`/`429`, and clean mapping to `IngestionStatus` (`rate_limited`, `not_found`, `private_or_unavailable`, `requires_authorization`, `provider_error`).
- `providers/tiktokOembedProvider.ts` — Zero-key fallback for public TikTok post URLs (`partial_success`, explicitly listing unavailable metrics/captions).
- `registry.ts` — Priority-ordered, capability-aware provider registry (`selectProviders(platform, urlType, requestedData)`).

### B. SQLite Persistence & Service Layer
- `electron/main/db/schema.ts` + Drizzle migration `0003`:
  - `social_profiles` (unique on `(platform, username)` / `platform_user_id`)
  - `social_posts` (unique on `(platform, platform_post_id)` / normalized `permalink`)
  - `social_metric_snapshots` (append-only historical metric snapshots per post!)
  - `social_ingestion_jobs` (tracks job status, provider, posts discovered, errors, timestamps)
- `electron/main/research/repositories/socialRepository.ts` — Idempotent upserts for profiles & posts, historical metric snapshot appends, and job logging directly on `sqliteStore`'s SQLite handle.
- `electron/main/research/services/socialIngestionService.ts` — Single entry point `ingestSocialUrl(request: SocialIngestionRequest)` executing the full 9-step workflow (validate → detect platform/type → resolve short links → select provider → fetch → normalize → persist → return structured result).
- `electron/main/agent/keyStore.ts` — Extend Keychain store with optional `socialDataKey` (`scrapecreators` encrypted in macOS Keychain / `SCRAPECREATORS_API_KEY` env var; never sent to renderer).

### C. App Integration (IPC, MCP/Direct API, and Clean UI)
- `src/api/types.ts`, `src/api/bridge.ts`, `electron/main/service.ts`, `src/hooks/useDb.ts`:
  - Expose `ingestSocialUrl(request)`, `getSocialKeyStatus()`, `saveSocialApiKey(key)`, `clearSocialApiKey()`.
- `electron/mcp/tools.ts`, `electron/main/httpTools.ts`, `electron/main/agent/activity.ts`, `electron/main/agent/directApiProvider.ts`:
  - Expose `ingest_social_url` tool so the agent can analyze any pasted TikTok or Instagram profile/post URL directly for Bedah Channel, ATM Remix, and creator profiling.
- `src/screens/workspace/SetupTab.tsx`:
  - Add a clean **Social Data (TikTok & Instagram)** card (macOS Keychain key input for ScrapeCreators + link to get 100 free credits).
- `src/shell/agent/SocialAnalyzeDock.tsx` (inline in Agent chat sidebar on `ideas`, plus accessible in UI):
  - **Input:** URL text field → **Action:** Analyze URL → **Output:** structured card showing detected platform, URL type, creator info, post info, available metrics, posts retrieved, provider + access method, missing fields & reasons, and ingestion status. Zero MP4/file upload fallback.

### D. Deterministic Tests & Provider Capability Report
- `electron/main/research/connectors/urlParser.test.ts` — TikTok/IG profile, post, Reel, short-link, tracking-param stripping, invalid/SSRF URL tests.
- `electron/main/research/services/socialIngestionService.test.ts` — Mocked provider tests for provider selection, capability mismatch, partial data (`oEmbed`), `requires_authorization`, `rate_limited`, `not_found`, `private_or_unavailable`, timeouts/failures, duplicate idempotent ingestion, SQLite persistence + metric snapshot history, and provenance preservation.
- `docs/SOCIAL-CONNECTOR-CAPABILITIES.md` — Full provider capability report documenting exact field availability per platform, URL type, and access method.
