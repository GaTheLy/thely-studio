# Implementation Plan — Sprint 3–6 (SYCAI Demo Refinements + Living Voice Corpus)

**Date:** 16 December 2026  
**Source Audits:**
- [docs/SYCAI-DEMO-FINDINGS.md](../../SYCAI-DEMO-FINDINGS.md)
- [docs/PRODUCT-AUDIT.md](../../PRODUCT-AUDIT.md)

**Core Guardrails (Preserved Across Every Sprint):**
- Free & open-source, user-owned BYO-AI (zero opaque credits).
- Everything editable by hand (Rule 1), receipts + Undo on every agent write (Rule 3), never fabricate URLs, metrics, or transcripts (Rule 10).
- Stage-gated Piece tabs stay strictly enforced (`Research → Script → Shot list → Edit → Publish kit → Results`).
- Zero-terminal UX for non-technical creators.

---

## Sprint 3 — Proof-Backed Pitches + 1-Click ATM Remix (`sprint3-proof-pitches-atm-remix`)

**Goal:** Close SYCAI's daily "no more guessing" pre-production loop inside TheLy's existing interactive Pitch Card and Ideas workspace.

### Milestone 3.1 — Proof-Backed Idea Pitches ("Watch Reference" Links)

**Files:**
- `src/domain/types.ts`
  - Extend `IdeaPitch` with optional fields:
    - `referenceUrl?: string`
    - `referenceSource?: string` (e.g., `youtube.com`, `theverge.com`, `@channel`)
    - `referenceMetric?: string` (e.g., `420k views`, `published 2d ago` — only when real)
- `src/api/types.ts` & `src/api/mock/writesIdeas.ts` & `electron/main/service.ts`
  - Extend `createIdea` input (`NewIdeaInput`) to accept optional `referenceUrl`, `referenceSource`, and `referenceMetric`.
  - When `referenceUrl` is provided, automatically seed:
    - `idea.brief.sources` with `[{ id, title: referenceSource || host, url: referenceUrl, note: referenceMetric }]`
    - `idea.whyNow` with `{ text: notes || 'Inspired by reference post', source: referenceSource || host, at: now }`
- `electron/mcp/tools.ts` & `electron/main/httpTools.ts`
  - Add `referenceUrl`, `referenceSource`, and `referenceMetric` to `suggest_ideas.inputSchema.properties.pitches.items.properties`.
  - Sanitize `referenceUrl` in `httpTools.ts` using `safeHttpUrl()` (reject non-http(s) / localhost URLs).
- `electron/main/agent/context.ts`
  - Update Rule 7 so whenever the agent pitches ideas grounded in Finds or web search, it attaches the real `referenceUrl` and `referenceSource` (plus `referenceMetric` only if explicitly observed — never fabricated, preserving Rule 10).
- `src/shell/agent/PitchCard.tsx`
  - Render a clean clickable reference chip (external link icon + `referenceSource` + optional `referenceMetric`) below the pitch angle when `item.referenceUrl` is present.
  - Pass `referenceUrl`, `referenceSource`, and `referenceMetric` into `createIdea.mutate(...)` when the creator clicks **Save**.
- `src/screens/ideas/IdeaBankScreen.tsx`
  - If an idea's `brief.sources[0]?.url` exists, make the `Why now` source clickable so creators can jump back to the reference post from the Ideas table too.

**Verification:**
- Unit tests in `electron/main/httpApi.test.ts` and `src/api/mock/ideasBank.test.ts` verify `suggest_ideas({ pitches })` persists sanitized `referenceUrl` / `referenceSource` / `referenceMetric`, and `createIdea` with a reference link populates `brief.sources` and `whyNow`.

---

### Milestone 3.2 — YouTube Reference Fetcher (Metadata + Public Captions)

**Files:**
- `electron/main/research/videoRef.ts` + `electron/main/research/videoRef.test.ts`
  - New helper `fetchVideoReference(rawUrl: string): Promise<VideoReference>` using SSRF-safe `safeHttpUrl` + bounded timeout (`10s`).
  - Supports `youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/shorts/...`:
    1. Fetches public watch page HTML (`https://www.youtube.com/watch?v=<id>`) and extracts `ytInitialPlayerResponse` JSON:
       - `title`, `author` (channel name), `lengthSeconds`, `viewCount`, `shortDescription`, `publishDate`.
       - Checks `captions.playerCaptionsTracklistRenderer.captionTracks` (preferring Bahasa Indonesia `id` or English `en`, falling back to first available track).
    2. If a public caption track exists, fetches the timedtext XML/JSON and strips timestamps into clean plain text (capped at ~4,000 chars to keep user BYO-AI token costs low).
    3. If captions are unavailable or disabled, returns `transcriptStatus: 'unavailable'` honestly (never guesses).
  - For non-YouTube URLs (TikTok / Instagram Reels / articles), returns normalized `{ url, platform, host, transcriptStatus: 'unsupported' }` so the creator can paste a transcript or let the agent use web search if available.
- `electron/mcp/tools.ts`, `electron/main/httpTools.ts`, `electron/main/agent/activity.ts`, `electron/main/agent/directApiProvider.ts`, `src/domain/workspace.ts`
  - Add new read-only agent tool `fetch_video_reference({ url })` (whitelisted across Claude MCP, Codex MCP, Antigravity MCP, and Direct API) so the agent can inspect any pasted reference video directly in chat with a clean live-timeline label (`"Inspecting reference video…"`).

**Verification:**
- Unit tests in `electron/main/research/videoRef.test.ts` cover YouTube watch/shorts/youtu.be URL parsing, `ytInitialPlayerResponse` extraction, caption XML cleaning, missing-captions fallback, and SSRF rejection of private/local URLs.

---

### Milestone 3.3 — 1-Click "Remix a video" (ATM: Amati → Tiru → Modifikasi) UI & Prompt Flow

**Files:**
- `src/screens/ideas/RemixVideoSheet.tsx` (new modal/sheet matching `NewIdeaSheet.tsx`)
  - Simple 2-field form:
    1. **Video link** (YouTube, Shorts, TikTok, or Reels URL — required)
    2. **Optional notes or pasted transcript** (helpful for TikTok/Reels or if you want a specific spin)
  - Submitting closes the sheet, opens the **Ideas** agent thread, and sends a structured ATM prompt instructing the agent to:
    1. Call `fetch_video_reference({ url })` (if YouTube) or use the pasted transcript/notes.
    2. Output a concise **Pattern Breakdown** in chat:
       - **Hook mechanic** (first 3–15s)
       - **Storytelling / pacing structure**
       - **Visual / format pattern**
       - **Why it worked**
    3. Call `suggest_ideas({ pitches: [...] })` with **3 fresh, non-plagiarized angles** adapted to the creator's pillars, language/register, and Voice Profile — with `referenceUrl`, `referenceSource`, and `referenceMetric` attached to every pitch!
- `src/screens/ideas/IdeasHeader.tsx`
  - Add **Remix a video** secondary button beside **New idea**.
- `src/screens/ideas/FindsList.tsx`
  - On YouTube Find rows (`youtube.com` / `youtu.be`), add a **Remix in my voice** button that immediately kicks off the same ATM flow with that Find's URL + title (1 click, no sheet needed).
- `electron/main/agent/context.ts`
  - Add concise ATM remix guidance (Rule 11): analyze *mechanics*, never copy wording, always cite the original video via `referenceUrl`, and be honest if captions weren't available.

**Verification:**
- Paste a YouTube URL into **Remix a video** → agent calls `fetch_video_reference`, returns Pattern Breakdown + 3 adapted pitches with clickable reference chips → clicking **Save** saves the idea with `brief.sources` and `whyNow` populated, with full Undo.
- Full check: `npm run typecheck && npm run lint && npm test && npm run build && npm run build:app`.

---

## Upcoming Sprints (High-Level Preview — Detailed Plans Before Each Sprint)

### Sprint 4 — Living Voice Corpus (`sprint4-living-voice-corpus`)
- Add `voice_examples` SQLite table (`id`, `pieceId`, `format`, `pillarId`, `kind: 'hook' | 'excerpt' | 'edit-diff' | 'cta'`, `beforeText?`, `afterText`, `performanceTier?`, `pinned`, `createdAt`).
- Build `electron/main/agent/voiceMemory.ts` to diff `script.versions[0]` vs final `userEdited` blocks and extract `Agent wrote → Creator changed to` pairs + finalized Hooks/CTAs.
- Auto-capture on `scheduled`/`published` + manual **"Learn my voice from this piece"** button; inject top 3–5 matching examples (~400–600 tokens) into `context.ts`.
- Inspectable, pinnable, deletable **"Learned from N pieces"** list in **Workspace › Content › Voice**.

### Sprint 5 — Day-1 "Bedah Channel" Audit (`sprint5-bedah-channel-audit`)
- Extend YouTube RSS ingestion to pull recent 15 public videos with title, publish date, and view counts (zero API key).
- Add **Audit channel** (*"Bedah channel"*) in Ideas & Workspace › Content → grounded teardown + **executable Action Steps** (1-click `update_strategy` or `suggest_ideas` with receipts + Undo).

### Sprint 6 — Multimodal Voice + Visual Signature (`sprint6-multimodal-style`)
- Drop 2–3 past `.mp4`/`.mov` exports into **Workspace › Content › Voice** to extract **Spoken Voice** + **Visual Signature** (framing, B-roll pacing, on-screen text style) with zero terminal setup.
- Inject `visualStyle` rules into Two-Column scripts and Shot list generation.
