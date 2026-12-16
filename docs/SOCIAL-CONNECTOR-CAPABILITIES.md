# Social Media Connector Capabilities Report (TikTok & Instagram)

**Last Updated:** 16 December 2026  
**Architecture:** Provider-independent connector registry (`electron/main/research/connectors/`), normalized SQLite persistence (`social_profiles`, `social_posts`, `social_metric_snapshots`, `social_ingestion_jobs`), and macOS Keychain (`safeStorage`) credential storage.

---

## 1. Provider Capability Matrix

| Platform | URL Type | Provider | Access Method | Available Fields | Unavailable Fields (Reported Honestly) | Required Setup / Cost |
|---|---|---|---|---|---|---|
| **TikTok** | Profile (`/@user`) | **ScrapeCreators** | `licensed_provider` | `username`, `displayName`, `bio`, `profileImageUrl`, `followerCount`, `followingCount`, `totalLikes`, `postCount`, `isVerified`, paginated `posts[]` with `views`, `likes`, `comments`, `shares`, `saves`, `caption`, `hashtags`, `mentions` | Private account posts (`private_or_unavailable`); native `transcript` if video has no captions | Optional API key in **Workspace › Setup** (`SCRAPECREATORS_API_KEY`). 100 free credits (no card); prepaid packs from $47 / 25k credits. |
| **TikTok** | Post (`/@user/video/:id`, `vm.tiktok.com`) | **ScrapeCreators** | `licensed_provider` | `platformPostId`, `username`, `permalink`, `caption`, `publishedAt`, `durationSeconds`, `thumbnailUrl`, `metrics.views/likes/comments/shares/saves`, native `transcript`, `hashtags`, `mentions` | `transcript` if native captions do not exist on that video | Same ScrapeCreators key. |
| **TikTok** | Post (`/@user/video/:id`, `vm.tiktok.com`) | **TikTok Public oEmbed** *(zero-key fallback)* | `public_oembed` | `platformPostId`, `username`, `permalink`, `caption`/`title`, `thumbnailUrl` (when exposed by TikTok oEmbed) | `metrics.views`, `metrics.likes`, `metrics.comments`, `metrics.shares`, `metrics.saves`, `transcript` (returns `partial_success`) | Free, zero key. |
| **TikTok** | Profile / Post | **TikTok Display API** *(future OAuth)* | `official_api` | Own authorized creator profile + own videos only | Arbitrary third-party URLs are **not** supported by TikTok Display API | Requires registered TikTok Developer App + App Review + creator OAuth. |
| **Instagram** | Profile (`/user/`) | **ScrapeCreators** | `licensed_provider` | `username`, `displayName`, `bio`, `profileImageUrl`, `followerCount`, `followingCount`, `postCount`, `isVerified`, paginated `posts[]` with `caption`, `mediaType`, `likes`, `comments`, Reel `views` (`require_play_counts=true`), `hashtags`, `mentions` | `metrics.saves` (private to owner); `metrics.views` on static image/carousel posts; private account posts (`private_or_unavailable`) | Same ScrapeCreators key. |
| **Instagram** | Post / Reel (`/p/:code/`, `/reel/:code/`) | **ScrapeCreators** | `licensed_provider` | `platformPostId`, `username`, `permalink`, `caption`, `publishedAt`, `mediaType`, `durationSeconds`, `thumbnailUrl`, `metrics.likes/comments`, Reel `metrics.views`, `transcript` (via `/v2/instagram/media/transcript`), `hashtags`, `mentions` | `metrics.saves` (private); `metrics.views` on image/carousel posts | Same ScrapeCreators key. |
| **Instagram** | Profile / Post | **Meta Instagram Graph / oEmbed** *(future OAuth)* | `official_api` | Own Business/Creator account posts & insights; public embed HTML with Meta App Token | Arbitrary third-party profiles & metrics are **not** supported | Requires Meta Developer App + Business Verification + App Review. |

---

## 2. Explicit Status & Provenance Guarantees

- **Missing values are never fabricated as `0`:** Every unavailable metric or field stays `undefined` and is recorded in `provenance.unavailableFields` with a plain-English reason.
- **Explicit `IngestionStatus`:** `success` | `partial_success` | `unsupported` | `requires_authorization` | `rate_limited` | `not_found` | `private_or_unavailable` | `provider_error`.
- **Idempotent SQLite persistence:** Re-ingesting a URL updates `social_profiles` / `social_posts` in place (unique on `(platform, username)` and `(platform, platform_post_id)`) and appends a fresh timestamped row to `social_metric_snapshots` for longitudinal tracking.
- **Security:** API keys are stored encrypted via Electron `safeStorage` (macOS Keychain) in `keys.json` (`0o600`), never committed, and never exposed to the renderer process. All URLs pass SSRF validation (`safeHttpUrl`) before any outbound request.
