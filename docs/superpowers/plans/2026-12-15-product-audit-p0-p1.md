# Implementation Plan — Product Audit P0 & P1 (Flow, Zero-Terminal BYO-AI, Indonesia Readiness & Living Voice Corpus)

Source Audits:
- [docs/PRODUCT-AUDIT.md](../../PRODUCT-AUDIT.md)
- [docs/UI-UX-AUDIT.md](../../UI-UX-AUDIT.md) (presentation/visual polish delegated to separate UI/UX Implementor Agent)

**Clean Separation of Concerns:**
- **This plan (Product / Backend / Domain / Agent Brain)** owns: domain rules (`src/domain/`), SQLite schema & migrations (`electron/main/db/`), BYO-AI Direct API providers + `safeStorage` Keychain (`electron/main/agent/`), Indonesia-ready research feeds (`electron/main/research/`), MCP tools (`electron/mcp/`), and functional wiring of `/welcome`, `SetupTab`, `PieceScreen`, and `VoiceSection`.
- **UI/UX Implementor Agent** owns: visual redesign, responsive layout (`@container`, drawers, swimlanes), design-system tokens/libraries, and micro-interactions.

---

## Sprint 1 — Packaging-First Flow, Indonesia Research & Creator Craft (`p0-packaging-indonesia-craft`)

### Task 1 (P0.3) — Unlock Packaging-First Workflow & Remove "I posted it" Gate
**Files:**
- `src/domain/board.ts` — unlock all applicable tabs (`research`, `script`, `shots`, `edit`, `publish`, `results`) immediately at `queued` while keeping `defaultTab(piece)` smart per stage and keeping `StageSteps` as a progress tracker (not a padlock).
- `src/screens/piece/PieceScreen.tsx` — remove locked-tab gating; keep stage advance working cleanly.
- `src/screens/piece/results/ResultsTab.tsx` & `src/api/mock/index.ts` — allow entering 48-hour numbers or dropping a screenshot on any piece's outputs without forcing `"I posted it"` first.
- `src/domain/rules.test.ts` & `docs/PRODUCT.md` — update tests and product doc to reflect Packaging-first unlocked tabs.

**Done when:**
- On a brand-new `queued` YouTube piece, a creator can open **Publish kit** (Titles + Thumbnails), **Script**, and **Results** immediately without advancing Kanban stages.
- `npm test` passes with updated `rules.test.ts`.

---

### Task 2 (P0.4a) — Workspace Language, Indonesian Timing & Methodology-Backed Scripting
**Files:**
- `src/domain/types.ts` — add `language?: 'id' | 'en' | string` and `register?: string` + `samples?: string[]` on `BrandVoice` (preserving pasted samples instead of discarding them!).
- `src/domain/workspace.ts` — update `voiceFromAnswers` to store `language`, `register`, and real pasted `samples`; default `readingWordsPerSecond` to `2.1` for Bahasa Indonesia (`2.6` for English).
- `electron/main/agent/context.ts` —
  1. Scope Rule 6 (`concise, plain English, sentence case, no hype, no exclamation marks`) **strictly to chat status commentary**, never to scripts, hooks, titles, or captions.
  2. Inject explicit `BrandVoice` language, register, and preserved writing samples into the prompt.
  3. Bake in **YouTube Long-Form** (Title/Thumbnail curiosity gap, 0:00–0:30 click validation, 60–90s pattern interrupts, `[visual]` cues, natural CTA) and **Short-Form** (0:00–0:03 scroll-stop hook, zero filler intros, rapid payoff, save/comment CTA) craft frameworks + pre-save self-critique against `voice.rules`, `voice.avoid`, and `strategy.guardrails`.

**Done when:**
- Unit tests verify `voiceFromAnswers` preserves raw samples and sets `2.1 wps` for Bahasa Indonesia.
- `buildSystemPrompt` tests verify chat-vs-script tone separation and craft rubric injection.

---

### Task 3 (P0.4b) — Indonesia-Ready Research Feeds (YouTube Channel RSS + Localized Google News)
**Files:**
- `electron/main/research/feeds.ts` + `feeds.test.ts` —
  1. Native **YouTube Channel RSS**: resolve `youtube.com/channel/UC...`, `youtube.com/@handle`, or `@handle` (extracting `channel_id` from channel HTML when given `@handle`, reusing SSRF-safe fetch) → `https://www.youtube.com/feeds/videos.xml?channel_id=...` (free, zero API key, unblocked in Indonesia). Parse Atom `<entry>` + `<yt:videoId>`.
  2. Parameterize Google News RSS locale by workspace language (`hl=id&gl=ID&ceid=ID:id` for `id`; `hl=en-US&gl=US&ceid=US:en` for `en`).
- `electron/main/research/runner.ts` — pass workspace `language` into `resolveSourceTarget` and support `@handle` → `channel_id` resolution before fetching feeds.
- `src/domain/workspace.ts` — stop suggesting ISP-blocked Reddit by default when workspace language is `id`; suggest YouTube channels + localized Google News instead.

**Done when:**
- Unit tests verify YouTube `channel_id` + `@handle` RSS parsing, `ID:id` vs `US:en` Google News URLs, and Indonesia-safe `suggestSources`.

---

## Sprint 2 — Zero-Terminal BYO-AI & 90-Second Onboarding (`p0-zero-terminal-onboarding`)

### Task 4 (P0.1) — Zero-Terminal BYO-AI (`DirectApiProvider` + `safeStorage` Keychain + Token Readout)
**Files:**
- `electron/main/agent/keyStore.ts` + `keyStore.test.ts` — encrypts/decrypts user-pasted Anthropic, OpenAI, and Gemini API keys via Electron `safeStorage` (macOS Keychain), stored as encrypted blobs in `<userData>/keys.json` (`0o600`), never plaintext and never printed in logs.
- `electron/main/agent/directApiProvider.ts` + `directApiProvider.test.ts` — zero-new-SDK direct HTTP provider (`fetch`) supporting **Anthropic Messages API**, **OpenAI Chat Completions API**, and **Google Gemini `generateContent` API**, running a bounded multi-step tool-calling loop directly against `runNamedTool(store, ...)` (all 20 CDE tools with receipts & Undo, Product Rule 4 `make_pieces` guard enforced), returning honest per-turn `{ inputTokens, outputTokens }` usage!
- `electron/main/agent/registry.ts` & `electron/main/service.ts` — when `mode === 'api-key'` and an in-app key is saved for the active provider, route straight to `DirectApiProvider` (zero CLI binary required!); when `mode === 'plan'`, keep `ClaudeProvider` / `CodexProvider` / `AntigravityProvider` as equal first-class options.
- `src/api/types.ts`, `src/api/bridge.ts`, `src/hooks/useDb.ts` — expose `saveProviderApiKey(provider, key)`, `clearProviderApiKey(provider)`, `testProviderConnection(provider)`, and optional `usage?: { inputTokens: number; outputTokens: number; provider: string; mode: 'plan' | 'api-key' }` on `ChatMessage`.
- `src/screens/workspace/SetupTab.tsx` — masked in-app API key input + **Test connection** green check + deep links to Anthropic/OpenAI/Google key pages + guided CLI plan checklist.

**Done when:**
- A creator on a clean Mac with **no CLI installed** can paste a Gemini, OpenAI, or Claude API key in-app, pass **Test connection**, and execute a full multi-tool agent turn with receipts, Undo, and transparent token readout.

---

### Task 5 (P0.2) — 90-Second "Seed Voice → First Filmable Piece" Onboarding
**Files:**
- `electron/main/research/youtubeSeed.ts` + `youtubeSeed.test.ts` — given a YouTube channel URL or `@handle`, fetches recent video titles & descriptions via public YouTube Channel RSS (zero API key) to seed voice + niche context.
- `src/screens/welcome/WelcomeScreen.tsx` — replace the 6-section form (moving weekly hours, days off, and 5-row duration table to sensible defaults in **Workspace › Planning**) with a crisp **3-step flow**:
  1. **Connect AI** (paste API key or verify connected CLI plan, live green status).
  2. **Seed Voice + Language** (`Bahasa Indonesia` / `English` + paste YouTube channel URL **or** 1–3 past scripts/captions → preserves real samples & sets `2.1` / `2.6` wps).
  3. **First Video** (enter 1 topic/idea → creates the Idea + `queued` YouTube Piece and navigates straight to the Piece screen ready to generate Packaging + Hooks + Script).

**Done when:**
- Starting from **Start empty**, a creator connects AI, seeds voice + language, and lands on their first piece in ≤ 3 steps and < 2 minutes.

---

## Sprint 3 — Living Voice Corpus (`p1-living-voice-corpus`, After P0 Validation)

### Task 6 (P1.1) — `voice_examples` Table, Edit-Diff Capture & Selective Context Injection
**Files:**
- `electron/main/db/schema.ts` + SQLite migration — add `voice_examples` table (`id`, `pieceId`, `format`, `pillarId`, `kind: 'hook' | 'excerpt' | 'edit-diff' | 'cta'`, `beforeText?`, `afterText`, `performanceTier?`, `createdAt`).
- `electron/main/agent/voiceMemory.ts` + `voiceMemory.test.ts` — extracts high-signal `Before (Agent) → After (Creator)` diff pairs from `script.versions[0]` vs. final `userEdited` blocks, plus finalized Hook & CTA exemplars; retrieves top 3–5 matching examples by `(format, pillarId, performanceTier)` (~400–600 tokens max).
- `electron/main/agent/context.ts` — dynamically injects retrieved `voice_examples` into `buildSystemPrompt`.
- `electron/mcp/tools.ts` & `electron/main/httpTools.ts` — wire automatic capture when a piece reaches `scheduled`/`published` + manual **"Train voice from this piece"** action.
- `src/screens/workspace/VoiceSection.tsx` — show `"Learned from N pieces"` with an inspectable, editable, deletable list of learned voice examples.

**Done when:**
- Finishing/editing 2–3 pieces populates `voice_examples`, visibly shapes Piece #4's hooks and phrasing, and every learned example is inspectable and deletable in **Workspace › Content › Voice**.
