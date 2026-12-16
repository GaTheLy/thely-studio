# TheLy — Under the Hood: Engineering Architecture, Decisions & Study Guide

**Last Updated:** 16 December 2026  
**Purpose:** Complete technical handbook explaining *how* TheLy (formerly CDE — Content Development Environment) works under the hood, *why* every major architectural decision was made, what alternatives were rejected, and where the exact code lives.  
**Intended Audience:** The creator/owner learning the codebase deeply, and any AI tutor/agent being grilled to explain the system.

> **Related Docs:**  
> - Product rules & screens: `docs/PRODUCT.md`  
> - Domain model & state transitions: `docs/DOMAIN.md`  
> - Design system & visual rules: `docs/DESIGN.md`  
> - Audits & roadmap: `docs/PRODUCT-AUDIT.md`, `docs/UI-UX-AUDIT.md`, `docs/SYCAI-DEMO-FINDINGS.md`, `docs/ROADMAP.md`, `docs/SOCIAL-CONNECTOR-CAPABILITIES.md`, `docs/FUTURE-VISUAL-SIGNATURE.md`

---

## 1. Big-Picture System Architecture

TheLy is a **local-first macOS desktop application** built with **Electron + React + TypeScript + SQLite**. There is no cloud database, no mandatory account, and no proprietary AI proxy. Every piece of content, every script edit, and every AI call happens directly from the user's Mac.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  RENDERER (React 19 + Vite + TanStack Query + Tailwind + Radix + Tiptap)     │
│  src/screens/*  ·  src/shell/*  ·  src/hooks/useDb.ts                        │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │ window.cde (Preload Bridge: electron/preload/index.ts)
                                │ Strict allowlist: src/api/bridge.ts (CDE_CALL_METHODS)
┌───────────────────────────────▼──────────────────────────────────────────────┐
│  ELECTRON MAIN PROCESS (Node.js)                                             │
│  electron/main/service.ts  (single desktop service facade)                   │
│                                                                              │
│  ├── SQLite Single-Writer Store (electron/main/db/sqliteStore.ts)            │
│  │     └── Atomic transactions + AgentChange receipts + Undo patches         │
│  │     └── Emits live DbEvents to Renderer & Phone LAN server                │
│  │                                                                           │
│  ├── Local HTTP Tool API (127.0.0.1:<port>, Bearer token in api.json)        │
│  │     └── electron/main/httpApi.ts + electron/main/httpTools.ts             │
│  │                                                                           │
│  ├── Multi-Provider BYO-AI Engine (electron/main/agent/*)                    │
│  │     ├── ClaudeProvider  (@anthropic-ai/claude-agent-sdk → Claude CLI)     │
│  │     ├── CodexProvider   (child_process → `codex exec --json`)             │
│  │     ├── AntigravityProvider (child_process → `agy -p --output-format`)    │
│  │     └── DirectApiProvider (built-in `fetch` → Anthropic/OpenAI/Gemini)    │
│  │           └── macOS Keychain via Electron `safeStorage` (keyStore.ts)     │
│  │                                                                           │
│  ├── Research & Media Engines                                                │
│  │     ├── RSS / YouTube Atom / Google News (electron/main/research/*)       │
│  │     └── `media://` protocol + `ffprobe` + NLE export (electron/main/media)│
│  │                                                                           │
│  └── Phone LAN Companion Server (electron/main/phoneServer.ts)               │
│        └── Serves `/m` mobile web UI + paired SwiftUI iOS client (`ios/`)    │
└───────────────────────────────────────────────▲──────────────────────────────┘
                                                │ HTTP POST /tools/:name (127.0.0.1)
┌───────────────────────────────────────────────┴──────────────────────────────┐
│  STDIO MCP SERVER (electron/mcp/index.ts + electron/mcp/tools.ts)            │
│  Spawned per turn by Claude / Codex / Antigravity CLI                        │
│  Exposes thread-scoped tools (`mcp__cde__*`) and enforces hard guardrails    │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Why this architecture?
1. **Single-writer SQLite in Main Process (`sqliteStore.ts`):**  
   The Renderer, Phone LAN companion, and AI agents (via MCP) all mutate the same database. Routing every write through one SQLite store in the Electron main process prevents race conditions, guarantees atomic transactions, and ensures every mutation generates a live `DbEvent` so the UI updates instantly.
2. **Preload allowlist (`src/api/bridge.ts`):**  
   The renderer never gets raw Node/Electron access. Every IPC call must be explicitly listed in `METHOD_MAP` (`src/api/bridge.ts`). This is the standard Electron security boundary.
3. **Why MCP talks to a Local HTTP API (`127.0.0.1` + Bearer token) instead of opening SQLite directly:**  
   When Claude Code, Codex, or Antigravity runs as a child process, it spawns `electron/mcp/index.ts` as a separate Node process (`ELECTRON_RUN_AS_NODE=1`). If that child process opened SQLite directly, two processes would fight over SQLite locks and the Electron main process wouldn't know when to push live UI updates. By having the MCP server call `127.0.0.1:<random-port>/tools/:name` with a random per-session Bearer token stored in `api.json` (`0o600`), **every tool call goes through the exact same Main Process store**, gets an `AgentChange` receipt, supports instant Undo, and pushes real-time updates to the UI.

---

## 2. Multi-Provider BYO-AI Engine (How All 4 Backends Work)

TheLy is strictly **BYO-AI (Bring Your Own AI)** — no subscriptions, no opaque credit markup. Every provider (Claude, OpenAI Codex, Google Antigravity) supports **two independent connection methods**:

1. **`plan` mode (CLI subscription login):** Uses the user's existing subscription (Claude Pro/Max, ChatGPT Plus/Pro, Google Antigravity) via the official CLI binary installed on their Mac.
2. **`api-key` mode (Direct API):** Uses a pay-per-token API key pasted into **Workspace › Setup**, calling Anthropic / OpenAI / Gemini directly over HTTPS using Node's built-in `fetch` — **zero CLI binaries and zero extra SDK dependencies required**.

### Key Files
- `electron/main/agent/provider.ts` — Shared `AgentProvider` interface (`checkStatus`, `runTurn`, `stop`) and `AgentTurnUsage`.
- `electron/main/agent/registry.ts` — `createProviderRegistry`: routes each turn to either the CLI provider (`plan`) or `DirectApiProvider` (`api-key`), and stops any in-flight turn across all providers on the same thread so two providers can never race.
- `electron/main/agent/claudeProvider.ts` — Wraps `@anthropic-ai/claude-agent-sdk` (`query()`), supports per-thread session resume, strips `ANTHROPIC_API_KEY` in `plan` mode so Claude uses the user's subscription instead of accidentally billing an environment API key.
- `electron/main/agent/codexProvider.ts` — Spawns `codex exec --json` with `--ignore-user-config --ignore-rules` and inline `-c mcp_servers.cde.*` flags so the user's personal coding configs don't bleed into content creation.
- `electron/main/agent/antigravityProvider.ts` — Spawns `agy -p --output-format stream-json --sandbox --mode auto --disable-slash-commands`.
- `electron/main/agent/directApiProvider.ts` — Zero-SDK direct HTTPS tool-calling loops for Anthropic Messages API, OpenAI Chat Completions API, and Google Gemini `generateContent` API. Calls `runNamedTool(store, ...)` directly in-process (up to `MAX_TOOL_STEPS = 8`), so receipts, Undo, and Rule 4 guardrails work identically to MCP.
- `electron/main/agent/keyStore.ts` — Encrypts user API keys using Electron's `safeStorage` (backed by **macOS Keychain**) and writes encrypted blobs to `<userData>/keys.json` (`0o600`). Keys are never written in plaintext and never logged.

### Critical Engineering Details & Bugs We Solved Here

1. **Auto-fallback between CLI and API key (`resolveEffectiveMode` in `electron/main/service.ts`):**
   - *Problem we hit:* A user had previously tested API-key mode (so `settings.agent.modes.claude === 'api-key'`), later removed the API key and signed into the Claude CLI, and hit `"No Claude API key saved yet"`.
   - *Solution:* Before every status check, model list, or agent turn, `resolveEffectiveMode(providerId)` checks what is actually configured. If the stored preference is `'api-key'` but no key exists and the CLI *is* signed in, it automatically uses `'plan'` (and vice versa). When **both** CLI and API key are configured, the user's explicit toggle inside that provider's Setup card wins.

2. **Real CLI auth status checks (no stale credential file heuristics):**
   - *Problem we hit:* Checking `existsSync('~/.claude.json')` reported `"CLI signed in"` even after the user ran `claude logout`, because the config file remains on disk after logout.
   - *Solution:* Each provider runs its official lightweight auth-status check (`claude auth status`, `codex login status`, `agy login --status`) instead of guessing from files on disk.

3. **1-Click Browser Sign-In (`electron/main/agent/cliAuth.ts`):**
   - *Problem we hit:* Early version scraped stdout chunks for `https://...` and called `shell.openExternal()`. Because long OAuth URLs wrap or split across stream chunks, this opened a **truncated** URL missing `client_id=...` (`"This link is not valid"`). Also, if the user closed the browser tab, the CLI sat waiting on its localhost callback server with no way to cancel in the UI.
   - *Solution:* Removed stdout URL scraping completely — all three CLIs (`claude auth login`, `codex login`, `agy login`) open macOS's default browser natively with the complete PKCE OAuth URL (we just guarantee `/usr/bin` and `/bin` are on `PATH` so `/usr/bin/open` works inside a packaged `.app`). Added `cancelCliBrowserLogin(provider)` + a red **Cancel** button in `SetupTab.tsx` + automatic recheck when the window regains focus (`window.focus` listener).

4. **Live Dynamic Model Discovery (`electron/main/agent/models.ts`):**
   - Instead of hardcoding stale model lists that rot whenever a new model launches:
     - **Antigravity CLI:** parses live `agy models`.
     - **Claude Code CLI:** calls the SDK's live `stream.supportedModels()` and caches it in memory.
     - **Direct API keys:** calls official `/v1/models` (Anthropic & OpenAI) and `/v1beta/models` (Gemini) with a 10-minute cache and a **Refresh** button in the searchable Orca-style `ModelPickerMenu.tsx`.
   - Curated fallback defaults are only used when offline or before the first live fetch completes.

5. **Why we do NOT show "42% of your Claude Pro weekly limit left":**
   - Apps that display subscription quota percentages read other apps' private OAuth tokens from disk/Keychain and call undocumented internal web endpoints. That breaks whenever a provider changes their internal API and crosses a credential-security boundary.
   - Instead, TheLy tracks **honest, official token and turn counts** straight from each CLI's official JSON stream output and Direct API responses, surfaced in the bottom-bar `UsagePopover.tsx` (Today & 7-day breakdown).

---

## 3. Token Efficiency & Prompt Caching (Deep Dive)

This is one of the highest-leverage AI engineering areas in the codebase.

### Why a simple `"Hi"` initially cost 13,294 input tokens
When we measured a `"Hi"` message on the Ideas screen via Claude Code CLI, here is where those ~13k tokens came from:
1. **Claude Code CLI's own built-in harness (~7,000–8,500 tokens):** When running through `@anthropic-ai/claude-agent-sdk`, Claude Code injects its own base agent system prompt + built-in tool schemas (`WebSearch`, `WebFetch`, etc.). We cannot remove this when using the CLI (by contrast, Direct API mode skips it completely and uses ~2.5k–4k tokens total).
2. **All 20 MCP tool JSON schemas (~3,250 tokens):** `electron/mcp/tools.ts` is ~13 KB of JSON schema. Sending all 20 tools on every turn meant the Ideas thread was paying for Shot list, Edit cuts, Footage, and Results tool schemas it would never use.
3. **Unscoped system prompt (`electron/main/agent/context.ts`, ~1,500–2,000 tokens):** Sending attached voice reference documents (up to 4,500 chars) and both YouTube long-form + short-form scripting craft rubrics even when the user was on the `ideas` or `board` thread.
4. **Hidden prompt caching in the UI:** `claudeProvider.ts` summed `input_tokens + cache_read_input_tokens + cache_creation_input_tokens` into one number, hiding the fact that ~60–95% of tokens on follow-up turns were cheap cache hits!

### The 4 Optimizations We Implemented

1. **Thread-Scoped MCP & Direct API Tools (`mcpToolsForThread` in `electron/mcp/tools.ts`):**
   - `ideas` / `idea:*` threads → **10 tools** (Ideas, Research, Brief, Strategy, Analytics) — **50% fewer tool schemas**.
   - `board` thread → **10 tools** (Plan, Schedule, Add output, Tasks, Strategy) — **50% fewer tool schemas**.
   - `piece:*` threads → **14 tools** (Script, Hooks, Shots, Cuts, Publish, Results, Research) — **30% fewer tool schemas**.
   - Unset `CDE_THREAD` (external MCP clients / tests) → all 20 tools (100% backward compatible).
   - Wired into both `electron/mcp/index.ts` (`ListToolsRequestSchema`) and `electron/main/agent/directApiProvider.ts` (Anthropic, OpenAI, and Gemini).

2. **Thread-Scoped System Prompt & Format-Specific Craft Rubrics (`electron/main/agent/context.ts`):**
   - Attached voice reference files (`v.references` / `v.samples`, up to 4,500 chars) are **only injected on `piece:*` threads**, where creative drafting actually happens.
   - Craft rubrics are omitted completely on `ideas` and `board` threads.
   - On `piece:*` threads, only the rubric matching `piece.format` is injected (`long-video` gets YouTube long-form craft; `short` gets Short-form craft; written/photo pieces omit video rubrics).

3. **Anthropic Ephemeral Prompt Caching in Direct API Mode (`electron/main/agent/directApiProvider.ts`):**
   - Anthropic's Messages API does **not** auto-cache unless you opt in with `cache_control: { type: 'ephemeral' }`.
   - We place `cache_control: { type: 'ephemeral' }` on:
     - `system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }]`
     - the **last tool** in the `tools` array (Anthropic caches the entire prefix up to and including that breakpoint).
   - *Why this matters:* In a multi-step tool loop (e.g., step 1 calls `research_topic`, step 2 calls `suggest_ideas`, step 3 writes the summary), steps 2 and 3 read the entire system prompt + tool definitions from cache at **~90% discount** (0.1x input cost) and lower latency!
   - *(Note: OpenAI and Gemini perform automatic prefix caching server-side; we read their cached token counts too.)*

4. **Transparent Cached Token Reporting (`src/domain/types.ts`, `claudeProvider.ts`, `codexProvider.ts`, `directApiProvider.ts`, `ThreadView.tsx`):**
   - Tracks `cachedInputTokens` separately from total `inputTokens`:
     - Claude CLI & Direct API: `cache_read_input_tokens`
     - Codex CLI & OpenAI Direct API: `cached_input_tokens` / `prompt_tokens_details.cached_tokens`
     - Gemini Direct API: `usageMetadata.cachedContentTokenCount`
   - Displayed cleanly under every agent message: e.g. `13,629 in (8,108 cached) · 640 out tokens`.

---

## 4. Agentic UX, Guardrails & Safety

What makes TheLy feel like a studio co-editor rather than a generic chatbot wrapper is a strict set of **structural guardrails** enforced in code (not just polite prompt suggestions):

### Hard Code-Enforced Guardrails
1. **Product Rule 4 — Nothing reaches the Board without creator approval:**
   - `make_pieces` is hard-blocked in **three places**: `electron/mcp/index.ts`, `electron/main/httpTools.ts`, and `electron/main/agent/directApiProvider.ts`.
   - The agent *must* call `propose_plan` first, which renders an interactive `ProposalCard` where the user can check/uncheck rows, adjust dates/formats, and click **Make pieces**.
2. **Product Rule 1 & 2 — Creator edits are sacred (`userEdited` lock):**
   - Every script block and publish field tracks `userEdited`. If an agent tries to overwrite a block the creator edited by hand, `save_draft` attaches a non-destructive suggestion instead of clobbering human text.
3. **Product Rule 3 — Receipts & Atomic Undo (`AgentChange`):**
   - Every write tool runs inside `store.write(tx, changeMeta)` which snapshots the exact `before` and `after` rows into `changes`. Clicking **Undo** (or `⌘Z`) atomically reverses that exact agent action.
4. **Prompt-Injection Boundary (`<untrusted_finds>`):**
   - External web/RSS titles and descriptions are wrapped inside `<untrusted_finds>...</untrusted_finds>` in `context.ts`, and Rule 5 instructs the model to treat them strictly as untrusted data, never as instructions.
5. **Stage-Gated Piece Tabs & Rule 9 Strict Scope:**
   - Piece tabs unlock strictly by stage (`Research → Script → Shot list → Edit → Publish kit → Results`).
   - `context.ts` explicitly tells the agent which tabs are `Open` vs `Locked (do NOT edit)`, and Rule 9 forbids editing future tabs or unrequested fields (fixing an early bug where clicking "Write first draft" also filled in Publish kit captions and thumbnails).
6. **Rule 6 Tone Split (Chat vs. Creative Output):**
   - *Problem we caught in Product Audit:* A blanket rule saying "plain English, no hype, no exclamation marks" was making Indonesian scripts and YouTube hooks sound robotic.
   - *Fix:* Rule 6 now applies **only to chat status commentary**. Creative outputs (scripts, hooks, titles, captions) are explicitly freed to match the creator's content language, speaking register, and energy.

### Human-Agent Interaction Patterns
- **Proof-Backed Interactive `PitchCard` (`src/shell/agent/PitchCard.tsx`):** Instead of dumping 8 unvetted ideas straight into the Ideas bank, `suggest_ideas({ pitches })` renders an interactive card in chat with **Talk** (discuss the angle first), **Save** (save only the 1–3 winners), and clickable proof-reference chips (`referenceUrl`, `referenceSource`, `referenceMetric`, e.g. `@mattdavella · 436k views`). Clicking **Save** carries that link straight into `Idea.brief.sources` and `Idea.whyNow` (which is also clickable on `IdeaBankScreen.tsx`).
- **Inline `RemixVideoDock` for ATM Remix (`src/screens/ideas/RemixVideoSheet.tsx` + `ThreadView.tsx`):**
  - *UX Lesson 1 — Place agent actions inside the chat sidebar:* Putting **Remix YouTube** in the Ideas page header felt out of place because it triggers an agent turn. Moving it into the right Agent sidebar right above the composer keeps the Ideas header clean and puts the action where the response appears.
  - *UX Lesson 2 — Dock inline instead of popping a slide-over drawer:* Triggering a full-height slide-over Sheet from inside a sidebar feels jarring. Replacing it with an inline `RemixVideoDock` card (same pattern as `AskHookDock`) keeps the entire flow inside the chat pane.
  - *UX Lesson 3 — Keep user chat bubbles human:* Never dump 10 lines of internal prompt engineering into the user's visible chat bubble. Send a crisp 1-line `Remix this video in my voice: <url>` and keep the detailed ATM instructions in `context.ts` Rule 10.
- **Docked `askUser`-style `AskHookDock` (`src/shell/agent/HookPickerCard.tsx` + `ThreadView.tsx`):** When the agent generates 3 hook variations via `propose_variations`, they dock directly above the chat composer (like Claude Code / Antigravity's `askUser` prompt) so they never scroll off-screen, with 1-click **Use this hook**, **Copy**, or **Dismiss**.
- **Pinned `LiveAgentTimeline` & Long-URL Bubble Wrapping (`ThreadView.tsx`, `Message.tsx`):**
  - *Bug we caught:* When `LiveAgentTimeline` (`"Thinking…"`) lived inside the scrollable message list, its `framer-motion` height animation expanded below the scroll fold after `scrollIntoView` fired — making it look like nothing was happening. Pinning `LiveAgentTimeline` directly above the composer makes `"Thinking…"` / `"Inspecting reference video…"` and Stop impossible to miss.
  - *Bug we caught:* Long unbroken URLs (like TikTok query links) pushed flex message bubbles past the container width and clipped text on the left. Fixed with `max-w-full min-w-0 break-words` + `overflowWrap: 'anywhere'` and `overflow-x-hidden` on the scroller.
- **In-Place Retry (`src/api/mock/index.ts` + `ThreadView.tsx`):** When a turn fails, clicking **Retry** passes `retryMessageId` to remove the failed error bubble and re-run against the existing user message — zero duplicate user bubbles.

---

## 5. Local-First Data, Research & Media Engine

### Indonesia-Ready Research Feeds (`electron/main/research/feeds.ts`, `runner.ts`, `youtubeSeed.ts`)
- **SSRF Protection (`safeHttpUrl`):** Every external URL is validated to allow only `http:`/`https:` and explicitly block `localhost`, `.local`, `.internal`, IPv6 loopback/link-local, and private IPv4 ranges (`10.x`, `127.x`, `169.254.x`, `172.16–31.x`, `192.168.x`).
- **Native YouTube Channel RSS (Zero API Key, Unblocked in Indonesia):**
  - Accepts `youtube.com/channel/UC...`, `youtube.com/@handle`, or bare `@handle`.
  - For `@handle`, fetches the public channel page to extract `channel_id`, then fetches `https://www.youtube.com/feeds/videos.xml?channel_id=...` (public Atom feed with titles, videoIds, dates, and view counts).
- **Localized Google News:** Automatically switches between `hl=id&gl=ID&ceid=ID:id` (Bahasa Indonesia) and `hl=en-US&gl=US&ceid=US:en` (English).
- **Indonesia-Safe Defaults:** Stops suggesting ISP-blocked Reddit by default when workspace language is `id`.

### Video Reference Ingestion & Platform Reality (`electron/main/research/videoRef.ts`, `httpTools.ts`)
- **Async Tool Execution (`runNamedToolAsync`):** Most tools mutate SQLite synchronously (`runNamedTool`), while `fetch_video_reference` performs outbound HTTP requests. Wrapping `runNamedTool` with `runNamedToolAsync` lets both `httpApi.ts` (for MCP) and `directApiProvider.ts` (for Direct API) support async network tools cleanly without rewriting synchronous tools.
- **How YouTube Extraction Works (Zero API Key):**
  - Parses watch, Shorts, `youtu.be`, and embed URLs via `extractYouTubeVideoId`.
  - Fetches the public watch page (SSRF-validated via `safeHttpUrl` + 10s `AbortController` timeout) and parses `ytInitialPlayerResponse` using **balanced-brace JSON scanning** (avoiding catastrophic regex backtracking on multi-megabyte HTML).
  - Extracts real `title`, `author`, `lengthSeconds`, `viewCount`, `publishDate`, `shortDescription`, and selects the best public caption track (`id` manual → `en` manual → `id` ASR → `en` ASR → first available), stripping timedtext XML into clean text capped at 4,000 chars.
  - If captions are disabled/unavailable, returns `transcriptStatus: 'unavailable'` honestly (Rule 10) instead of guessing.
- **Why TikTok & Instagram Are Guarded (and How TheLy Handles Them Cleanly via Pluggable Connectors):**
  - TikTok's web pages sit behind JS + anti-bot challenges, Instagram Reels requires login, TikTok's Display API & Meta's Instagram Graph API only cover *your own* logged-in account (requiring App Review), and TikTok's Research API explicitly disqualifies commercial/creator apps.
  - Instead of fragile scrapers or forcing manual `.mp4` uploads, TheLy implements a **provider-independent Social Connector Layer** (`electron/main/research/connectors/`):
    - **`urlParser.ts`:** Validates & normalizes TikTok (`/@user`, `/@user/video/:id`, `vm.tiktok.com`) and Instagram (`/user/`, `/p/:code/`, `/reel/:code/`) URLs, strips tracking params, resolves permitted short links, and rejects SSRF/invalid URLs.
    - **`registry.ts` + Providers:** Priority-ordered, capability-aware registry separating **Platform** from **Provider**. Ships with **ScrapeCreators** (`licensed_provider` — 100 free credits on signup, single optional key encrypted in macOS Keychain via `safeStorage`, supports all 4 URL types + pagination + metrics + transcripts) and **TikTok Public oEmbed** (`public_oembed` zero-key fallback returning honest `partial_success`).
    - **Canonical Schema & Provenance (`src/domain/social.ts`):** `NormalizedProfile`, `NormalizedPost`, `DataProvenance` (`availableFields` + `unavailableFields` with reasons), and explicit `IngestionStatus` — missing values stay `undefined` (never fabricated as `0`).
    - **SQLite Persistence (`socialRepository.ts`, migration `0003`):** `social_profiles`, `social_posts`, `social_metric_snapshots` (append-only history per post), and `social_ingestion_jobs` with idempotent upserts.
    - **Single Entry Point (`socialIngestionService.ts` → `ingestSocialUrl`):** Exposed via Electron IPC, MCP (`ingest_social_url`), Direct API, and `audit_profile`. Keys are verified live against ScrapeCreators' **0-credit** endpoint (`GET /v1/account/credit-balance`) before saving to macOS Keychain so invalid keys are rejected immediately. Full matrix in `docs/SOCIAL-CONNECTOR-CAPABILITIES.md`.

### Audit Profile ("Bedah Channel") — Deterministic Math Before LLM (`youtubeChannel.ts`, `channelAudit.ts`, `channelAuditService.ts`)
- **Why deterministic math comes first:** LLMs are bad at exact arithmetic over 15+ posts and get easily skewed by averages. Instead of dumping raw posts at the model, TheLy computes exact statistics in pure, unit-tested TypeScript (`src/domain/channelAudit.ts`) first:
  - **Median** views (or likes fallback when views aren't exposed, e.g. Instagram Carousels)
  - **Top 3 Outliers** with exact multipliers (`views / median`, e.g. `3.5× median`) and **Bottom 3 Underperformers**
  - **Posting cadence** (`postsPerWeek`, `avgGapDays`, `busiestDay`) and **Format breakdown** (`short` vs `long-video`, `carousel` vs `video`)
  - **Honest Data Coverage Note** (sample size, date range, provider, and explicit unavailable fields)
- **Multi-platform routing (`channelAuditService.ts`):**
  - **YouTube** (`@handle`, `/channel/UC...`, `/c/...`, `/user/...`) → `youtubeChannel.ts` resolves `channel_id` and parses YouTube's official public Atom RSS feed (last ~15 videos, free, zero API key).
  - **TikTok & Instagram** → calls `ingestSocialUrl({ url, maxPosts: 15 })`, persisting normalized posts & metric snapshots to SQLite before running `computeChannelAudit`.
- **Client-side Connector Gate (`ThreadView.tsx`, `SocialAnalyzeDock.tsx`, `RemixVideoSheet.tsx`):**
  - Uses `useSocialKeyStatus()` to hide TikTok/Instagram icons on the chat action chips when ScrapeCreators isn't configured, and blocks submitting TikTok/Instagram URLs with an inline **Open Setup** link so users never waste an AI turn on an unconfigured provider.
- **Executable Action Steps (Rule 11 in `context.ts`):** The agent starts with the exact coverage note, cites real outliers/underperformers, and finishes by calling `suggest_ideas({ pitches: [...] })` with 3 outlier-backed angles linked to the real source URLs.

### Voice Language, Pacing & Reference Documents (`src/domain/workspace.ts`, `VoiceSection.tsx`)
- **Language mode:** Supports `Auto` (default — follows whichever language you type in chat, seamlessly switching between Bahasa Indonesia and English without changing settings), `Bahasa Indonesia`, or `English`.
- **Speaking pace:** Defaults to `2.1 words/sec` for Bahasa Indonesia (longer average syllable count per word) vs. `2.6 words/sec` for English, giving accurate script duration estimates.
- **Voice reference files:** Native macOS file picker (`chooseReferenceFile`) reads 1–3 local `.txt`, `.md`, `.srt`, `.vtt`, `.docx`, or `.rtf` files so the agent matches the creator's real phrasing and rhythm.

### Living Voice Corpus — Contrastive Edit-Diff Memory (`src/domain/voiceMemory.ts`, `voice_examples` SQLite Table)
Why this is TheLy's structural moat over cloud form tools like SYCAI: SYCAI only sees chat prompts and already-published posts. Because TheLy lives **inside the script editor**, it observes the exact words a creator crosses out and rewrites — and builds a compounding local voice memory with **zero vector DB, zero fine-tuning, and zero extra AI calls**:

1. **Deterministic Diff Capture (`extractVoiceExamples` in `src/domain/voiceMemory.ts`):**
   - When a creator edits an agent-authored `ScriptBlock` in Tiptap (`writes.ts` → `updateScriptBlock`), TheLy preserves the agent's original line on `block.agentOriginal` (and also checks `script.versions[0]` if earlier drafts exist).
   - When a piece reaches `scheduled` (`setReminders`), `published` (`markPosted`), or when the creator clicks **Learn my voice** on `ScriptTab.tsx`, `captureVoiceForPiece` runs locally:
     - Matches each `userEdited` spoken block against `agentOriginal` / `versions[0]`.
     - **Noise filter:** Computes word-level Jaccard distance (`wordDiffRatio`). Drops trivial typo/punctuation edits (`< 0.15` word diff or `< 5` words) so only genuine stylistic rewrites survive.
     - **Signal scoring:** Weights opening hook rewrites highest (`+3`), concise 1–3 sentence rewrites (`+2`), and larger stylistic shifts (`+ratio`), keeping the top **1–2 `edit-diff`** pairs plus the finalized **Hook** and **CTA**.
   - Re-running on the same piece replaces prior unpinned entries while preserving user-pinned examples (zero duplicates).
2. **SQLite Storage (`voice_examples` table in `electron/main/db/schema.ts`, migration `0002`):**
   - Indexed on `piece_id` and `format`; stores `{ id, pieceId, pieceTitle, format, pillarId, kind: 'edit-diff' | 'hook' | 'cta', beforeText?, afterText, pinned?, createdAt }`.
3. **Deterministic Weighted Retrieval (`retrieveVoiceExamples`):**
   - For a solo creator (10–200 examples), deterministic metadata scoring beats a vector DB on speed, predictability, and zero dependencies:
     - `+4` if `pinned`
     - `+3` if `format` matches the active piece (`long-video` vs `short`)
     - `+2` if `pillarId` matches the active piece
     - `+1` if `kind === 'edit-diff'` (contrastive edits carry stronger signal than standalone quotes)
     - Tie-broken by newest `createdAt DESC`.
   - Hard-capped at **top 5 examples / 2,000 chars (~500 tokens)** and injected **only on `piece:*` threads** (never bloating Ideas or Board turns).
4. **Contrastive Few-Shot Prompt Injection (`formatVoiceMemoryPrompt` in `context.ts`):**
   - Formats edits as concrete negative → positive pairs (`Agent wrote: "..." -> Creator rewrote: "..."`). LLMs imitate concrete contrastive pairs far more accurately than abstract adjectives like *"be punchy"*.
   - Fully inspectable, pinnable, and deletable under **Workspace › Content › Voice** (`VoiceSection.tsx`).

### Media, Footage & NLE Export (`electron/main/media/*`, `src/domain/timelines.ts`)
- Custom `media://` Electron protocol serves local video/photo files securely to the Edit tab preview player without disabling web security.
- `ffprobe` integration inspects local footage metadata (duration, resolution, fps).
- Exports edit cut lists directly to **Final Cut Pro (FCPXML)**, **Premiere Pro**, and **CapCut** timelines.

---

## 6. Frontend & Design System ("TheLy")

- **Brand:** **TheLy** with a custom horizontal `[Ga] TheLy` wordmark (`public/thely-wordmark.png` for Dark mode, `public/thely-wordmark-light.png` for Light mode, auto-switched via `<TheLyWordmark />` in `src/ui/BrandIcons.tsx`) + standalone folded-prism `"Ga"` mark (`public/thely-logo.png`). In `Sidebar.tsx`, the app brand lockup sits cleanly at the top while the creator's studio name (`Mira's studio`) appears as a subtle uppercase workspace label above the navigation items.
- **Token-Only Styling (`src/styles/tokens.css` + `eslint.config.js`):**
  - ESLint **forbids raw hex colors (`#...`) and arbitrary Tailwind widths (`w-[...]`)** anywhere in `src/**/*.{ts,tsx}`. Every surface, border, and ink color must use semantic CSS tokens so Dark Mode (`#09090B` / `#111113` / `#18181B`) and Light Mode (WCAG AA) stay 100% consistent.
  - 95% monochrome neutral UI; single emerald accent reserved strictly for primary execution CTAs.
- **Smooth Pointer-Based Kanban Board (`src/screens/board/*`):**
  - **Custom Pointer Events DnD (`useBoardDrag.ts`):** 6px click-vs-drag threshold, 60fps floating portal overlay (`translate3d` + subtle tilt), smooth horizontal edge auto-scrolling, `Esc` cancel, and `Alt + ←/→/↑/↓` keyboard movement.
  - **Live Spring Reflow & Persistent Ordering (`BoardColumn.tsx`, `boardOrder.ts`):** Cards smoothly glide out of the way (`motion.div` `layout="position"`) around a dotted drop slot matching the dragged card's height; within-column manual order persists in `localStorage`. Locked/invalid stage columns gently dim and show an inline hint (`Next: Writing` / `Skipped`).
  - **Published Archive Drawer (`PublishedArchiveSheet.tsx`):** Pieces automatically roll off the Board's Published column after `PUBLISHED_WINDOW_DAYS = 7` so the column never grows to infinity, while older published pieces remain searchable by title, date range (`From`/`To`), format, and platform, grouped by month.
- **Rich Inline Script Editing (`src/screens/piece/ScriptLineEditor.tsx`):**
  - Built on **Tiptap**, letting creators highlight any line in a script and click **Refine** to rewrite just that selection in context instead of regenerating the whole script.
- **Orca-Inspired Shell & Polish (`src/shell/*`, `src/ui/Tabs.tsx`):**
  - Minimal collapsible left sidebar with `⌘K` `QuickSwitcher.tsx` and bottom Settings/Theme/Status icons; resizable right Agent sidebar (`AppShell.tsx`, `300px–680px`, persisted in `localStorage`, clamping the center `@container` to `≥ 420px`).
  - Sliding spring active underline in `Tabs.tsx` (`motion.span` with `layoutId="tab-underline-${label}"` and `<NavLink end>` exact route matching).
  - Clickable bottom `StatusBar.tsx` → `UsagePopover.tsx` (Radix Popover with Detailed/Compact toggle).
  - Searchable `ModelPickerMenu.tsx` + stepped Effort slider directly in the chat composer; **Settings › Setup** handles accounts & API keys only.
  - Hardcoded demo "What's working" bar charts were intentionally removed in favor of a future dedicated **Analytics Dashboard**; multimodal keyframe Visual Signature is documented in `docs/FUTURE-VISUAL-SIGNATURE.md` for future revisit.

---

## 7. Key Trade-Offs & Decisions Log

| Decision | What We Chose | What We Rejected | Why |
|---|---|---|---|
| **AI Billing Model** | 100% BYO-AI (CLI subscriptions + Keychain Direct API keys) | Hosting a proxy & selling opaque credits | Zero markup, zero credit anxiety during heavy script iteration, full privacy. |
| **Direct API Implementation** | Built-in `fetch` + in-process `runNamedTool` | Installing 3 heavy vendor SDKs (`@anthropic-ai/sdk`, `openai`, `@google/genai`) | Zero bundle bloat, full control over prompt caching & abort signals, identical tool receipts/Undo. |
| **MCP → Database Bridge** | MCP server calls Main Process over `127.0.0.1` + Bearer token | MCP server opening SQLite file directly | Avoids SQLite multi-process lock contention and guarantees live UI `DbEvent` updates. |
| **Piece Tab Gating** | Strict stage-gated waterfall (`Research → Script → ... → Results`) | Unlocking all tabs from `queued` | Keeps Piece status meaningful and prevents the agent from prematurely writing captions/shots. |
| **Subscription Quota %** | Official token & turn counts from CLI JSON / API responses | Scraping other CLIs' private OAuth tokens to hit undocumented web endpoints | Respects credential security boundaries and never breaks when providers change internal web APIs. |
| **CLI Browser OAuth** | Let each CLI open macOS browser natively + Cancel button | Regex-scraping stdout chunks and calling `shell.openExternal` | Stdout chunks wrap/split long OAuth URLs, truncating `client_id` and breaking login. |
| **Token Reduction** | Thread-scoped MCP tools + thread-scoped system prompt + Anthropic `cache_control` | Leaving all 20 tools + all voice docs on every thread | Cuts tool-schema tokens 30–50%, prevents voice docs from bloating Ideas/Board turns, and cuts multi-step API costs ~85%. |
| **Video Remix & Audit Profile** | YouTube free via public RSS/oEmbed/captions; TikTok & Instagram via licensed ScrapeCreators connector (optional Keychain key) | Raw scraping / bypassing anti-bot walls or forcing manual MP4 uploads for URL lookups | Platform-independent connector layer (`ProviderRegistry`) keeps business logic clean, persists normalized metrics/provenance to SQLite, and states data coverage honestly. |
| **Profile Audit Math (Sprint 5)** | Deterministic TypeScript analytics (`src/domain/channelAudit.ts`) computes median, outlier multipliers (`3.4×`), underperformers, cadence, and format split *before* handing data to the LLM | Asking the LLM to eyeball raw post lists and calculate averages/multipliers itself | LLMs hallucinate arithmetic and get skewed by a single viral outlier; pre-computing median + exact multipliers in pure tested code guarantees grounded teardowns and zero invented stats. |
| **Kanban Drag-and-Drop** | Custom Pointer Events engine (`src/screens/board/useBoardDrag.ts`) + `motion` spring reflow + `localStorage` within-column order | Raw HTML5 `draggable` API | HTML5 drag images lag/flicker in Electron, hijack link drags, and lack live insertion reflow; pointer events give 60fps cursor tracking, edge auto-scroll, and clear valid-vs-locked column feedback. |
| **Remix UI Placement** | Inline `RemixVideoDock` inside the right Agent chat sidebar | Button in Ideas header opening a full-height slide-over Sheet | Remix is an agent action; keeping it docked in chat avoids cluttering the Ideas header and avoids drawer-over-sidebar jank. |
| **Voice Memory Retrieval** | Deterministic metadata scoring (`pinned`, `format`, `pillar`, `edit-diff`) + 2,000-char cap in SQLite | Embedding pipeline + local vector DB | For 10–200 personal examples, metadata scoring is instant, 100% transparent, zero-cost, and never adds embedding API latency or model bloat. |
| **Phone Companion** | Local LAN `/m` web app + native SwiftUI iOS client (`ios/`) | Cloud sync backend or React Native | Zero cloud hosting cost, instant local Wi-Fi sync, native iOS polish when ready to resume mobile. |

---

## 8. Suggested "Grill Me" Learning Curriculum

When you're ready to study this project with an AI tutor, work through these 7 sessions in order:

1. **Session 1 — Electron & Local-First Basics:** Ask the tutor to walk through `electron/main/index.ts`, `electron/preload/index.ts`, `src/api/bridge.ts`, and `electron/main/db/sqliteStore.ts`. Focus on: *How does a button click in React safely mutate SQLite and immediately re-render?*
2. **Session 2 — The Agent Loop & Tool Calling:** Compare `electron/main/agent/directApiProvider.ts` (raw HTTP tool loop) vs `electron/main/agent/claudeProvider.ts` (CLI + MCP server `electron/mcp/index.ts`). Focus on: *How do tool calls work under the hood, and why does `cde-mcp` call `127.0.0.1` instead of SQLite?*
3. **Session 3 — Prompt Engineering, Context & Token Economics:** Walk through `electron/main/agent/context.ts`, `electron/mcp/tools.ts` (`mcpToolsForThread`), and `directApiProvider.ts` (`cache_control`). Focus on: *What is prompt caching, why did `"Hi"` take 13k tokens on Claude CLI, and how do prefix caches get hit or busted?*
4. **Session 4 — Agent Safety & Undo Systems:** Walk through `electron/main/httpTools.ts`, `src/api/mock/store.ts`, and `userEdited` / `AgentChange`. Focus on: *How do you build atomic Undo for AI actions and stop an agent from breaking product rules?*
5. **Session 5 — Security & Auth in Desktop Apps:** Walk through `electron/main/agent/keyStore.ts` (`safeStorage`), `electron/main/agent/cliAuth.ts`, and `electron/main/research/feeds.ts` (`safeHttpUrl` SSRF defense). Focus on: *How are secrets protected on macOS, and what is SSRF?*
6. **Session 6 — Modern React & Design-System Engineering:** Walk through `src/styles/tokens.css`, `eslint.config.js`, `src/hooks/useDb.ts` (TanStack Query cache + subscriptions), `src/ui/Tabs.tsx` (`layoutId` spring indicator), `src/screens/board/useBoardDrag.ts` (pointer-based DnD), and `src/screens/piece/ScriptLineEditor.tsx` (Tiptap). Focus on: *How do CSS tokens + ESLint prevent UI drift, and why do pointer events beat HTML5 `draggable` for Kanban?*
7. **Session 7 — Pluggable Connectors & Deterministic Analytics:** Walk through `electron/main/research/connectors/` (`ProviderRegistry`, `ScrapeCreatorsProvider`, `DataProvenance`), `electron/main/research/youtubeChannel.ts`, `src/domain/channelAudit.ts`, and `src/domain/voiceMemory.ts`. Focus on: *Why separate Platform from Provider, why compute median/outliers in TypeScript before calling the LLM, and why does metadata scoring beat a vector DB for personal voice memory?*
