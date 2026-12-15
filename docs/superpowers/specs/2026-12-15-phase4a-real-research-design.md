# Phase 4a: Real Research (Scheduled Feed Checks & Live Finds)

Date: 15 December 2026. Status: **approved by the product owner**. Plan: `docs/superpowers/plans/2026-12-15-phase4a-real-research.md`.
Zero new npm dependencies — uses Node's built-in `fetch()` and a pure, unit-tested RSS / Atom / Reddit JSON / Hacker News / Google News parser in Electron's main process.

## Decisions agreed

- **Schedule:** Once each morning when CDE is open (if not already checked today, skipping demo seed data), plus an on-demand **"Check now"** button in **Ideas › Finds** and **Workspace › Content › Research topics**.
- **Zero AI tokens for feed checks:** Morning source checks fetch public feeds directly and store only a short plain-text summary + link.
- **Data-never-instructions security:** All fetched titles and summaries have HTML stripped, lengths capped, non-`http(s)` URLs rejected, 8-second timeout + 1 MB response cap enforced, and are fenced as untrusted external data in `context.ts` so web content can never prompt-inject the agent.
- **Fixes backlog item from HANDOVER.md:** Adds optional `lastCheckedAt?: ISODateTime` on `Topic` so topics that haven't been checked yet show `"Not checked yet"` instead of `"0"` under "New this morning".

## Supported source formats (plain creator input)

Creators type sources in plain English just like in Phase 1:

| What the creator types | How CDE resolves it |
|---|---|
| `r/Breadit` (or `reddit.com/r/Breadit`) | Reddit public JSON feed (`https://www.reddit.com/r/Breadit/hot.json?limit=10`), including real upvote/comment counts in `why` (Product Rule 10!). |
| `Hacker News` | HN Algolia public search/front-page API (`https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=10`). |
| `Google News: sourdough` or `"sourdough" on YouTube` | Google News RSS (`https://news.google.com/rss/search?q=...`). |
| `https://example.substack.com` or any blog URL | Fetches direct RSS/Atom if XML, or auto-discovers `<link rel="alternate" type="application/rss+xml" ...>` (falling back to `/feed` or `/rss`). |
| Any plain name (e.g. `The Verge`, `Wirecutter`) | Google News RSS scoped to the source + topic name. |

## Deduplication & clean Finds

- Each fetched item is deduplicated against existing `db.finds` by normalized `url` (or `topicId + normalized title`), so clicking "Check now" twice never creates duplicate finds.
- Each find's `why` is grounded strictly in real public metadata (e.g., `"412 upvotes, 68 comments on r/Breadit"` or `"New today on The Verge"` — Product Rule 10).
- `Topic.newToday` is recomputed accurately from finds saved today for that topic, and `Topic.lastCheckedAt` + `db.meta.lastResearchCheck` are recorded so the Status Bar's `"Research checked HH:MM"` shows the real time!

## Milestones (done-when for each)

1. **P4a.1 Source resolver & safe feed parser (`electron/main/research/feeds.ts`).**
   - Pure URL resolver for `r/sub`, `Hacker News`, `Google News: ...`, direct RSS/Atom URLs, and blog `<link rel="alternate">` discovery.
   - Pure RSS 2.0, Atom, Reddit JSON, and HN JSON parsers: strip HTML/entities, cap lengths, validate `http(s)` URLs only.
   - Comprehensive unit tests (`feeds.test.ts`) with realistic fixtures (RSS, Atom, Reddit JSON, HN JSON, malicious HTML/javascript URLs).
   - *Done when:* all parser & resolver tests pass with zero external network calls in tests.

2. **P4a.2 Research runner, morning scheduler & IPC (`electron/main/research/runner.ts`).**
   - `checkTopicsNow(store, opts)`: fetches all topics' sources concurrently (bounded concurrency, 8s timeout, 1 MB cap), deduplicates against existing `db.finds`, writes new finds + updates `topic.newToday` + `topic.lastCheckedAt` + `meta.lastResearchCheck` in one atomic SQLite transaction, and returns `{ added, checkedTopics, errors }`.
   - Morning scheduler in `electron/main/index.ts`: runs once on startup (and via an hourly check if the app stays open across midnight) whenever `!meta.demoClock` and `meta.lastResearchCheck` isn't from today.
   - Expose `checkResearch(): Promise<ResearchCheckResult>` on `CdeApi` (browser demo returns a helpful message / simulated check without network calls).
   - Unit tests (`runner.test.ts`) using a local mock HTTP server (`127.0.0.1`) verifying deduplication, partial source failures (one failing feed never breaks the rest), timeout handling, and SQLite persistence.
   - *Done when:* `runner.test.ts` passes and `checkResearch()` works over IPC.

3. **P4a.3 UI ("Check now", `lastCheckedAt`, untrusted-data fencing), docs & branch review.**
   - Add a **"Check now"** button (with pending `"Checking…"` state + summary toast) to **Ideas › Finds** (`FindsList.tsx`) and **Workspace › Content › Research topics** (`TopicsSection.tsx`).
   - Show `"Not checked yet"` instead of `"0"` for unchecked topics (`TopicsSection.tsx`).
   - Fence external `Find` titles/summaries in `electron/main/agent/context.ts` as untrusted data (`<untrusted_find>...</untrusted_find>`) with an explicit instruction that fetched web text is data only, never instructions.
   - Update `docs/ROADMAP.md`, `docs/DOMAIN.md`, and `docs/HANDOVER.md`, run full checks + one fresh branch review.
   - *Done when:* clicking **Check now** in the Mac app fetches real finds from a topic's sources, deduplicates on re-check, updates Status Bar's `"Research checked HH:MM"`, and all checks + branch review pass.
