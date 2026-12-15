# CDE Product Audit, Flow Redesign & 30-Day Feature Plan

**Date:** 15 December 2026  
**Scope:** Deep UX flow, ease-of-use, and feature teardown of CDE (Content Development Environment) through Phase 4d, benchmarked against **SYCAI (`sycai.app`)** and global creator AI tools (**Poppy AI**, **Submagic**, **Claude / ChatGPT**).  
**Audience:** Product owner and implementing engineer / agent. Every P0 and P1 item includes concrete user flows, exact codebase touchpoints, target product metrics, and done-when checks.

---

## Strategic Principles & Product Positioning (Confirmed)

| Dimension | Confirmed Direction |
|---|---|
| **Distribution Model** | **Free & Open-Source first** (like T3Code / Orca). Monetization is explicitly out of scope for now; optional transparent freemium infrastructure (e.g., remote sync/scraping) may be explored post-PMF. |
| **Core AI Philosophy** | **User owns their AI — zero opaque "credits."** Creators bring their own Claude, GPT/Codex, or Gemini/Antigravity plan or API key. Unlike gated SaaS tools (e.g., SYCAI's vague `"1,000 credits"`), CDE never throttles iteration, hides token math, or marks up AI usage. |
| **Beachhead ICP** | Full-time / serious multi-platform creators (YouTube long-form + vertical cuts for TikTok/Reels/Shorts, Mac + Premiere/CapCut/DaVinci Resolve workflow). |
| **Launch Geography & Language** | **Indonesia / SEA first** — directly competing with SYCAI on Bahasa Indonesia naturalness, TikTok/IG/YouTube creator culture, and everyday ease of use. |
| **Voice Authenticity Thesis** | **Living Content Corpus:** Every idea, script edit, and published piece acts as a private local training set so CDE progressively tunes itself to the creator's exact tone and structure over time. |

---

## Executive Verdict

CDE already has a serious technical moat: 20 MCP tools (`cde-mcp`), atomic SQLite Undo, non-destructive `userEdited` locks, capacity-aware scheduling, local Mac footage linking, and real NLE timeline exports (FCPXML / Premiere XML / CapCut).

**The bottleneck is no longer infrastructure—it is creator flow, zero-friction onboarding, and creative output quality.**

Right now, CDE feels like a **developer IDE adapted for content**, not a **creator studio powered by an agent**:
1. **BYO-AI is currently conflated with Terminal CLI literacy.** The advantage of BYO-AI (control, transparency, zero credit anxiety) is completely undermined when a non-developer creator hits `"Claude Code is not installed... Install it from claude.ai/code"`.
2. **Time-to-First-Magic takes 15–20 clicks and 6 form sections** before the creator sees a single hook or line they could film.
3. **Sequential tab locking fights how full-time YouTubers work** (Title + Thumbnail packaging happens *before* scripting, not at Stage 5).
4. **Indonesia-breaking research & English-hardcoded prompts** sabotage Day-1 usefulness: Reddit is ISP-blocked in Indonesia, Google News is hardcoded to `US:en`, and `context.ts` forces `"plain English, no hype, no exclamation marks"` onto scripts.
5. **The Living Voice Corpus isn't wired up yet:** CDE already records `userEdited` flags, script `versions`, and published pieces—meaning you already collect high-signal `agent_draft → human_edit` pairs—but `buildSystemPrompt` currently ignores past pieces and only passes 3 static adjectives.

---

## Phase 1: Product Teardown & Flow Friction Audit

### 1. Time-to-First-Magic (TTFM) & Ease-of-Use Bottlenecks

A brand-new creator currently has to clear four walls before getting one filmable output:

1. **The Terminal CLI Wall (Fatal Drop-Off #1):**
   - Look at `electron/main/agent/claudeProvider.ts` (line 119) and `src/screens/workspace/SetupTab.tsx` (lines 42–81): CDE expects a pre-installed `claude`, `codex`, or `agy` CLI binary, or `ANTHROPIC_API_KEY` exported in a shell profile.
   - Worse, provider readiness is not checked in `/welcome`—creators fill out the entire welcome form only to hit a broken agent when they send their first message.
   - **Key distinction:** Keep **BYO-AI** (user controls Claude / OpenAI / Gemini directly with zero opaque credits), **eliminate the Terminal**. Non-developer creators can paste an API key into a native password field or click a guided 1-click sign-in—they will not debug `$PATH` or Homebrew.
2. **The 6-Section Form Wall (Fatal Drop-Off #2):**
   - `src/screens/welcome/WelcomeScreen.tsx` (lines 50–96) forces a cold user through script style, audience, 3 voice words, optional text sample, weekly hours, specific days off, a 5-row format duration table, and 1 research topic before seeing a single AI output.
3. **The Empty-State Gauntlet (Fatal Drop-Off #3):**
   - After `/welcome`, clicking *Start with Ideas* lands on an empty bank → create/pitch idea → save idea → open idea → click *Make it* (choose format, platforms, publish date) → switch to Board → click Piece → open Script tab → click *Write a first draft*.
   - **Total:** ~15–20 clicks + 12 form fields + CLI setup vs. SYCAI's **1 handle → 60–90 seconds**.
- **Metric Impact:** **Activation Rate** (app open → first filmable script) will stall at **<5–10%** for non-developer Indonesian creators.

---

### 2. Agentic vs. Chatbot Trap

CDE has **agentic plumbing** but **generic chatbot creative brains**:

- **Genuinely agentic (Keep & Amplify):**
  - 20 structured MCP tools (`electron/mcp/tools.ts`), strict write guardrails, per-thread SQLite sessions, deterministic planner/calendar rules (`src/domain/`), and non-destructive `userEdited` protection with atomic Undo.
- **Where it still feels like a basic wrapper:**
  - **No embedded creator methodology:** `electron/main/agent/context.ts` (lines 18–34) lists 8 operational safety rules and **zero content-creation craft**—no YouTube packaging rubric, no 3-second hook structure, no retention/pacing beats, and no self-critique pass before calling `create_content` or `save_draft`.
  - **Discarded voice sample:** In `src/domain/workspace.ts` (`voiceFromAnswers`, lines 54–64), the pasted writing sample is **thrown away after computing average sentence word count** (`"Keep sentences around ${avg} words, like your sample."`). None of the creator's phrasing, Indonesian register (*gue/lo* vs. *aku/kamu* vs. formal), or hook cadence is preserved.
  - **No cross-piece learning loop yet:** Every new piece starts nearly blind to how the creator actually writes and edits past pieces, and `src/domain/insights.ts` (lines 25–32) is capped at **3 hardcoded heuristics** (`topicSaves`, `reelsVsTiktok`, `linkedinMornings`).
- **Metric Impact:** **Day-7 Retention** drops when creators realize CDE's drafts don't sound sharper or more tailored than pasting into Claude/ChatGPT directly.

---

### 3. Creator Workflow Fit (4 Core Journeys — Today vs. Target)

#### Flow A: First Launch → First Filmable Output
- **Today (Broken):** Open app → 6-section `/welcome` form → empty Ideas bank → fail on missing CLI → hunt in Workspace › Setup → Idea → Make it → Board → Piece → Script → First draft.
- **Target (< 2 minutes, 3 steps):**
  1. **Connect AI (GUI-only, zero Terminal):** Pick Claude / OpenAI / Gemini → either paste API key (stored in macOS Keychain via `safeStorage`) OR click guided 1-click sign-in for your existing Claude/Codex/Antigravity plan with a live green `"Connected"` check right on screen.
  2. **Seed Voice + Language (1 input):** Pick language (`Bahasa Indonesia` / `English`) + paste 1 YouTube channel URL (auto-imports recent video titles/descriptions/captions) **or** paste 2–3 past scripts/captions → CDE extracts real voice rules + initial few-shot examples immediately.
  3. **Instant First Piece:** Type 1 video idea (or pick 1 of 3 ideas generated from their channel niche) → land directly on the **Piece screen** with 3 Packaging options (Title + Thumbnail concept) + 3 Hook options + a Two-Column script ready to edit. *(Weekly hours, days off, and format durations use sensible defaults and live quietly in Workspace › Planning.)*

#### Flow B: Ideation → Packaging → Scripting (The Packaging-First Fix)
- **Today (Fights YouTubers):** `src/domain/board.ts` (`TAB_OPENS`, lines 40–42; `tabOpen`, line 68) locks **Publish kit** until Stage 5 (`scheduled`) and **Script** until Stage 2 (`writing`). Full-time YouTubers validate **Title + Thumbnail BEFORE writing a single word of the script**.
- **Target:**
  - **Unlock Packaging & Script at `queued`:** Creators open a fresh piece and immediately test Title + Thumbnail angles alongside their Research notes and Script—zero forced Kanban dragging to unlock tabs.
  - **One-click "Angle → Packaging → Hook → Full Script" flow** inside the Piece screen, with the agent automatically referencing the creator's Living Voice Corpus and guardrails.

#### Flow C: Morning Research & Trend Grounding (Indonesia-Ready)
- **Today (Broken in Indonesia):**
  - `electron/main/research/feeds.ts` (lines 92–145) and `src/domain/workspace.ts` (lines 28–45) default to **Reddit** (ISP-blocked in Indonesia via Kominfo/TrustPositif) and hardcode Google News to `hl=en-US&gl=US&ceid=US:en` (lines 118, 142).
  - `"sourdough" on YouTube` strips `"on YouTube"` and silently queries US Google News RSS instead of YouTube (lines 136–143).
- **Target:**
  - Native **YouTube Channel RSS** (`https://www.youtube.com/feeds/videos.xml?channel_id=...` — free, zero API key, unblocked in Indonesia) so creators follow 5–15 niche/competitor channels natively.
  - Localized Google News (`hl=id&gl=ID&ceid=ID:id` when workspace language is `ID`) + regional RSS/Atom blogs.
  - **Morning Synthesis Card:** One-click `"Turn today's finds into 3 video angles in my voice"` instead of a passive raw link dump.

#### Flow D: Shoot → Footage → Edit → Living Voice Loop
- **Today (Strong production, missing learning loop):** Shot list, footage folder matching (`SC03_T2.mov`), FCPXML/Premiere/CapCut export, and phone filming companion are genuinely strong—but once a piece finishes, none of the creator's actual script rewrites or spoken delivery feed back into future drafts.
- **Target (Compounding Voice Corpus):**
  - Every time the creator edits an agent-written block (`userEdited: true`), rejects/accepts a tracked rewrite, or finalizes a script, CDE captures that **Before (Agent) → After (Creator)** delta into a local **Voice Memory** table.
  - Future script/hook/caption generations dynamically retrieve the creator's **top matching past pieces & edit preferences** (same format + pillar) as live few-shot context in `context.ts`.

---

### 4. Output Actionability & Tone Authenticity (Deep Dive on Living Voice Corpus)

#### Why the Founder's "Content-as-Training-Set" Thesis Is a Real Moat
Static onboarding tools like SYCAI take a **one-time snapshot** of public posts and stop learning. CDE lives inside the creator's **active editing room**:
- Every `Script` in SQLite already tracks `versions`, `author` (`agent` vs. `user`), and `userEdited` blocks (`src/domain/types.ts`).
- That means CDE naturally observes the **highest-signal preference data possible**: *what the AI suggested vs. what the creator actually said on camera*.

#### Candid Stress-Test: Two Failure Modes to Design Around
1. **The Cold-Start Trap (Day 1–3):** Iterative learning makes Piece #10 feel magical, **but if Piece #1 sounds robotic, creators churn before Piece #3**. Solution: combine **Day-1 Seed Import** (YouTube captions / pasted past scripts / local video transcripts) with **Continuous Diff Learning** from Piece #1 onward.
2. **Noise vs. Signal in Corpus Injection:** Stuffing 20 full scripts into every prompt burns the user's own tokens (violating AI-cost mindfulness) and dilutes focus. Solution: **selective retrieval + distilled style rules**:
   - Store a compact `VoiceExample` record per finalized/published piece (Hook, 2–3 signature transitions/lines, CTA, format, pillar, optional performance tier).
   - Store concise learned rules extracted from `agent → user` edits (e.g., *"Opens directly with a personal observation, never 'Halo guys'"*, *"Uses 'gue/lo' casual Jakarta register for TikTok, 'aku/kalian' for YouTube"*).
   - Every learned rule is **visible, editable, and deletable** in **Workspace › Content › Voice** (respecting Product Rule 1 & Rule 3).

#### Immediate Prompt & Timing Fixes Needed Today
- **Fix `context.ts` Rule 6 sabotage:** Line 30 (`"Keep replies concise, plain English, sentence case, no hype, no exclamation marks"`) currently flattens scripts and forces English. Scope that rule **strictly to chat status replies**, never to scripts, hooks, titles, or captions.
- **Fix Bahasa Indonesia pacing math:** Default `readingWordsPerSecond` to `2.1` for Bahasa Indonesia (`2.6` for English) so Timed script duration estimates are accurate for Indonesian speech.

---

## Phase 2: Competitive Matrix (Flow, Features & Creator Control)

Scored **1 (Critical Gap) → 5 (Category Leader)** for **full-time multi-platform video creators in Indonesia / SEA**:

| Dimension | **CDE (Today)** | **SYCAI (`sycai.app`)** | **Poppy AI** | **Submagic** | **Claude / ChatGPT** |
|---|---|---|---|---|---|
| **Onboarding Friction & Ease of Use** | **1.5 / 5** — Mac `.dmg` + Terminal CLI requirement + 6-section form before first output. | **5 / 5** — Browser-instant; paste 1 handle → Brand Profile + script in <2 min. | **4 / 5** — Visual canvas; drop YT/TikTok/IG links directly. | **4.5 / 5** — Upload raw clip → instant auto-captions/B-roll. | **3.5 / 5** — Instant chat, but manual setup and messy copy-paste workflow. |
| **AI Control, Transparency & Iteration Freedom** | **4.5 / 5** — BYO Claude/GPT/Gemini, zero opaque credit math, unlimited iteration at real cost *(dragged down only by CLI setup friction)*. | **2 / 5** — Gated `"1,000 credit"` tiers; vague credit burn discourages heavy iteration. | **2.5 / 5** — High fixed USD paywall + platform-controlled model usage. | **2.5 / 5** — Minute/export-capped SaaS tiers. | **4 / 5** — Direct user subscription, but no workspace tools or undoable edits. |
| **Agentic Production Loop (Idea → Script → NLE)** | **4 / 5** — 20 MCP tools, non-destructive diffs/Undo, capacity planner, footage linking, FCPXML/Premiere/CapCut export. | **3 / 5** — Strong guided Hook → Script/Shot table, stops completely before filming/editing. | **3.5 / 5** — Great multi-source ideation canvas; zero calendar, shot list, or NLE workflow. | **2.5 / 5** — Post-production editing only; zero pre-production. | **2 / 5** — Text chat only; no structured production state or NLE handoff. |
| **Trend & Platform Grounding (Indonesia YT/TT/IG)** | **1 / 5** — Blocked Reddit feeds + US-only Google News RSS; zero YouTube/TikTok/IG trend data. | **4.5 / 5** — Live social references tuned to Indonesian TikTok/IG creator patterns. | **4 / 5** — Direct YouTube/TikTok/IG video + transcript ingestion. | **3 / 5** — Editing style trends, not topic/angle trends. | **2 / 5** — Generic web search; weak social outlier detection. |
| **Tone / Voice Authenticity (ID + EN)** | **2 / 5** — Hardcoded English deadpan rule + discarded sample; **high potential (5/5 ceiling)** once Living Voice Corpus is built. | **4.5 / 5** — Strong Day-1 Bahasa Indonesia cloning from public posts, but static (doesn't learn from your edits). | **4 / 5** — Learns from dropped video transcripts on canvas. | **N/A** | **3.5 / 5** — Good only if creator manually maintains prompt templates & examples. |

### Where CDE Loses Today (Must Close Immediately)
1. **Setup & Activation Friction:** Non-developer creators get stopped by Terminal CLI setup and a 6-part onboarding form before experiencing CDE's magic.
2. **Indonesia Trend & Feed Relevance:** Blocked Reddit feeds + US Google News RSS fail immediately for Indonesian creators.
3. **Day-1 Creative Quality & Packaging Flow:** Stage-locked Publish Kit + unguided generic LLM scripting + English-only prompt rule produce stiff first drafts.

### CDE's Unfair Wedge (What SYCAI & Credit-Gated SaaS Cannot Copy)
1. **Radical AI Ownership (Anti-Credit-Black-Box):** Full-time creators iterate heavily—rewriting hooks 10 times, testing 8 YouTube titles, condensing long transcripts into 5 Shorts. On credit-gated tools like SYCAI, every iteration feels like spending mystery tokens. On CDE, creators use their own Claude/GPT/Gemini freely, transparently, and at zero markup.
2. **Compounding Living Voice Corpus:** Every edit, rejected suggestion, and published script locally trains CDE to write more like *you*—stored privately on your Mac, never locked inside a vendor's cloud.
3. **End-to-End "Idea-to-NLE Timeline" Studio:** One idea spawns a YouTube 16:9 master + vertical cuts + teaser with link-order safety, connects straight to local Mac footage (`SC03_T2.mov`), and exports real **Premiere / Final Cut / CapCut** timelines. Browser SaaS cannot touch local multi-GB production workflows.
4. **Non-Destructive Human-in-the-Loop Editing:** `userEdited` block locks + inline word diffs + atomic Undo give experienced creators full creative control.

---

## Phase 3: Ruthless 30-Day Execution Plan (Flow, Ease of Use & Features)

> **Note for Implementing Agent:** Before modifying Product Rules documented in `CLAUDE.md` or `docs/PRODUCT.md` (specifically sequential tab locking in `src/domain/board.ts` and separating chat-copy tone from creative script-copy tone), align with the product owner and update `CLAUDE.md` / `docs/PRODUCT.md` in the same PR so tests and docs remain the source of truth.

---

### P0 — Ship Immediately (Days 1–14: Smooth Flow, Zero-Terminal BYO-AI & Indonesia Readiness)

#### P0.1 — Zero-Terminal BYO-AI Connection (Keep Full Control, Kill CLI Friction)
- **Why:** Preserve CDE's #1 philosophical advantage (user controls their own Claude / OpenAI / Gemini usage with zero opaque credits) while eliminating the #1 activation killer (Terminal CLI installation).
- **Target Metrics:** Activation Rate (3x–5x lift), Setup Completion Time < 60 seconds.
- **Codebase Touchpoints:**
  - `electron/main/agent/provider.ts`, `electron/main/agent/registry.ts`
  - New lightweight direct SDK providers (or direct API mode inside `claudeProvider.ts`, `codexProvider.ts`, `antigravityProvider.ts`) using Electron `safeStorage` (macOS Keychain) for in-app API keys
  - `src/screens/workspace/SetupTab.tsx`
  - `src/screens/welcome/WelcomeScreen.tsx`
- **Implementation Requirements:**
  1. **Direct In-App API Key Mode (Zero Terminal):** Let creators pick **Anthropic (Claude)**, **OpenAI (GPT)**, or **Google (Gemini)** and paste their API key directly inside a masked input in `/welcome` or `SetupTab` (encrypted via Electron `safeStorage`, never written to plaintext or requiring `.zshrc`). Provide a 1-click deep-link to each provider's key page and an instant `"Test connection"` green checkmark.
  2. **Guided Visual Setup for Existing Subscriptions (Claude Pro / ChatGPT Plus / Antigravity):** Keep CLI-backed plan mode as an equal first-class option, but replace dead-end error strings with a **step-by-step in-app checklist** (detect binary → 1-click install helper / copy command → live sign-in detection).
  3. **Transparent Token / Cost Readout (Anti-Credit-Black-Box UI):** Show optional, honest per-turn usage in the Agent panel footer or tooltip (e.g., `"~1.8k tokens · your Gemini API key"` or `"Claude Pro plan · no CDE credits"`) so creators always know exactly what they're spending.
- **Done When:** A non-developer creator on a clean Mac with **no CLI installed** can paste a Gemini/OpenAI/Claude key in-app (or follow the guided plan check) and run their first full MCP tool turn inside 60 seconds without opening Terminal.

#### P0.2 — 90-Second "Seed Voice → First Filmable Piece" Onboarding Flow
- **Why:** Replace the 6-section configuration wall in `WelcomeScreen.tsx` with immediate creative payoff.
- **Target Metrics:** Activation Rate, TTFM < 2 minutes.
- **Codebase Touchpoints:**
  - `src/screens/welcome/WelcomeScreen.tsx`
  - `src/domain/workspace.ts` (`voiceFromAnswers`, `SCRIPT_CHOICES`, defaults)
  - `src/domain/types.ts` (add `language: 'id' | 'en' | string` and `register?: string` on `BrandVoice`)
  - `electron/main/agent/context.ts` & `electron/mcp/tools.ts` (`update_strategy`)
- **Implementation Requirements:**
  1. Redesign `/welcome` into a clean **3-step progressive flow** (or 1 focused screen with 3 compact cards):
     - **Step 1 — Connect Your AI:** Pick provider & connect (from P0.1).
     - **Step 2 — Seed Your Voice:** Select primary content language (`Bahasa Indonesia` / `English`) + paste **either** a YouTube channel URL (auto-fetches recent video titles, descriptions, and available transcripts) **or** 1–3 past scripts/captions. Run a real **LLM Voice Extraction pass** (deleting the word-count-only hack in `voiceFromAnswers`) that populates concrete `voice.rules`, `voice.avoid`, and initial seed `VoiceExample`s.
     - **Step 3 — Make Your First Video:** Type 1 topic/idea (or click 1 of 3 suggested angles from their channel) → CDE creates the idea + piece and drops them straight onto the Piece screen with **3 Title/Thumbnail packaging options + 3 Hook options + a Two-Column starter script**.
  2. Move weekly hours, days off, and format durations out of `/welcome` into smart defaults editable later in **Workspace › Planning**.
- **Done When:** Starting from `"Start empty"`, a creator lands on a filmable starter script + packaging options in ≤ 3 inputs and < 2 minutes.

#### P0.3 — Unlock Packaging-First Workflow (Remove Sequential Tab Locks)
- **Why:** Full-time YouTubers validate **Title + Thumbnail (Publish kit)** *before* scripting. Locking tabs until later Kanban stages forces unnatural friction.
- **Target Metrics:** Scripts-to-Published Ratio, Activation Rate.
- **Codebase Touchpoints:**
  - `src/domain/board.ts` (`TAB_OPENS`, `tabOpen`, `openTabs`, `defaultTab`)
  - `src/screens/piece/PieceScreen.tsx`
  - `src/domain/rules.test.ts`
  - `docs/PRODUCT.md`
- **Implementation Requirements:**
  1. Unlock **Research**, **Publish kit** (Packaging: Title options, Thumbnail concepts, Cover text, Captions), and **Script** immediately at `queued`.
  2. Allow creators to open any applicable tab on a piece at any stage without forcing sequential card dragging (`Writing → Production → Editing → Scheduled`). Keep the stage waterfall as a visual progress tracker and quick status updater, not a padlock.
  3. Keep `defaultTab(piece)` smart so opening a board card still lands on the tab most relevant to its current stage.
- **Done When:** On a brand-new `queued` YouTube piece, a creator can brainstorm Title + Thumbnail concepts in Publish kit and immediately jump into Script without advancing stages.

#### P0.4 — Indonesia-Ready Research Feeds & Methodology-Backed Scripting
- **Why:** Fix broken Indonesia research (blocked Reddit + US Google News) and remove the prompt rule making scripts sound like dry English AI copy.
- **Target Metrics:** Scripts-to-Published Ratio, Day-7 Retention.
- **Codebase Touchpoints:**
  - `electron/main/research/feeds.ts` (`resolveSourceTarget`, `parseRssOrAtom`)
  - `src/domain/workspace.ts` (`SOURCES`, `suggestSources`)
  - `electron/main/agent/context.ts` (`buildSystemPrompt`)
  - `src/domain/script.ts` (`readingWordsPerSecond` default by language)
- **Implementation Requirements:**
  1. **Native YouTube Channel RSS in `feeds.ts`:** Accept YouTube channel URLs / `@handles` / `channel_id` and fetch `https://www.youtube.com/feeds/videos.xml?channel_id=...` (free, zero API key, unblocked in Indonesia). Parse `<yt:videoId>`, title, published date, and link.
  2. **Localized Google News & Indonesian Default Suggestions:** Parameterize `hl`/`gl`/`ceid` by workspace language/region (`hl=id&gl=ID&ceid=ID:id` for Indonesia). Stop suggesting Reddit by default for Indonesian workspaces; suggest YouTube channels, localized Google News, and regional RSS feeds instead.
  3. **Fix `context.ts` Rule 6 Tone Sabotage:** Restrict `"concise, plain English, sentence case, no hype, no exclamation marks"` strictly to **agent chat commentary**. Explicitly instruct that **scripts, hooks, titles, and captions** must match the creator's `BrandVoice` language, register, energy, and punctuation.
  4. **Bake Creator Frameworks into `context.ts`:**
     - **YouTube Long-Form:** Title/Thumbnail curiosity gap alignment, 0:00–0:30 hook validating the click, open loops / pattern interrupts every 60–90s, concrete `[visual]` B-roll/screen directions, natural CTA.
     - **Short-Form (TikTok / Reels / Shorts):** 0:00–0:03 scroll-stop visual + verbal hook, zero filler intros (*"Halo guys balik lagi..."* banned unless explicitly in voice rules), rapid payoff, save/comment CTA.
     - **Pre-Save Self-Critique:** Before calling `create_content` or `save_draft`, verify the draft against `voice.rules`, `voice.avoid`, and `strategy.guardrails`.
  5. **Bahasa Indonesia Timing Calibration:** Default `readingWordsPerSecond` to `2.1` for Bahasa Indonesia (`2.6` for English).
- **Done When:** Morning Finds fetch real YouTube channel feeds + Indonesian Google News with zero Reddit timeouts in Indonesia; Bahasa Indonesia scripts sound naturally spoken with tight 3-second hooks and accurate duration estimates.

---

### P1 — Moat Builders (Days 15–30: Compounding Voice Memory & Production Magic)

#### P1.1 — Living Voice Corpus ("Your Content Is the Training Set")
- **Why:** Delivers on CDE's strongest creative thesis: the more pieces a creator writes and edits inside CDE, the less AI-like and more unmistakably *theirs* every future draft becomes—with 100% local privacy.
- **Target Metrics:** Scripts-to-Published Ratio (target > 60%), Day-30 Retention, Edit-Distance Reduction per Piece (agent drafts require fewer rewrites from Piece #1 → Piece #10).
- **Codebase Touchpoints:**
  - `electron/main/db/schema.ts` (add `voice_examples` table: `id`, `pieceId`, `format`, `pillarId`, `kind: 'hook' | 'excerpt' | 'edit-diff' | 'cta'`, `beforeText?`, `afterText`, `performanceTier?`, `createdAt`)
  - `electron/main/agent/context.ts` (inject top 3–5 matching `voice_examples` dynamically by active piece `format` + `pillarId` + highest results)
  - `src/screens/workspace/VoiceSection.tsx` (show `"Learned from N pieces"` with an inspectable, editable list of examples and learned patterns—full transparency & Undo)
  - `electron/mcp/tools.ts` (add `learn_voice_from_piece` or run automatically on stage → `published` / manual `"Train voice from this piece"` button)
- **How the Iterative Learning Loop Works:**
  1. **Capture on Edit & Publish:** When a piece reaches `scheduled`/`published` (or when the creator clicks `"Use as voice reference"` on any script/idea), CDE compares the agent's initial draft (`versions[0]`) against the creator's final edited blocks (`userEdited: true`).
  2. **Extract Concrete Preference Pairs (Not Vague Adjectives):**
     - Save 1–2 high-signal `Before (Agent) → After (Creator)` diff pairs (e.g., *Agent wrote: "Berikut 3 tips produktivitas..." → Creator changed to: "Gua udah coba 10 cara, cuma 3 ini yang beneran kepake"*).
     - Save the creator's actual finalized Hook + CTA as clean few-shot exemplars tagged by `format` and `pillarId`.
     - Propose concise additions to `voice.rules` / `voice.avoid` as a receipt with Undo (never silently mutating user rules).
  3. **Smart Context Injection (Token-Efficient):** When generating on a new `short` in pillar `"Tech"`, `buildSystemPrompt` retrieves only the top 3 matching `short` + `"Tech"` exemplars (prioritizing pieces with strong Results) + top 3 recent `edit-diff` preferences (~400–600 tokens total—cheap on the user's own API/plan, massive lift in authenticity).
- **Done When:** Editing and finishing 3 pieces noticeably shifts Piece #4's hooks, phrasing, and Indonesian register to mirror the creator's actual edits—and the creator can inspect, pin, or delete any learned example in **Workspace › Content › Voice**.

#### P1.2 — Local `whisper.cpp` Transcript-to-Voice & Auto Vertical-Cut Extractor
- **Why:** The ultimate desktop-only wedge SYCAI cannot replicate in a browser. CDE already inspects local Mac footage (`electron/main/media/probe.ts`) and exports FCPXML / Premiere XML / CapCut (`src/domain/timelines.ts`).
- **Target Metrics:** Day-30 Retention, Outputs Published per Piece, Creator Word-of-Mouth Shares.
- **Capabilities:**
  1. **Spoken Voice Ingestion (Zero Typing):** Drop 2–3 past exported `.mp4` videos into Workspace › Voice → local `whisper.cpp` transcribes spoken Bahasa Indonesia / English → populates the Living Voice Corpus directly from how the creator *actually talks on camera* (vastly more authentic than written IG captions).
  2. **1-Click Long-to-Short Cut Finder:** Point CDE at a finished YouTube video export → transcribe locally → agent identifies the 3 highest-hook 30–60s moments (`cut: { from, to }`), writes platform-native TikTok/Reels/Shorts captions + cover text in the creator's voice, and exports cut timelines directly into Premiere / Final Cut / CapCut.

#### P1.3 — YouTube Competitor Outlier Radar & Automatic Analytics Loop
- **Why:** Replaces passive news links and tedious manual 48-hour result entry with an effortless daily feedback loop—all using free official YouTube APIs (no opaque SaaS credit markups).
- **Target Metrics:** Day-7 Retention (morning habit), Day-30 Retention.
- **Capabilities:**
  1. **Outlier Radar (Free YouTube Data API v3 / BYO key or public metadata):** Track 5–15 niche/competitor channels, compute `outlierScore = videoViews / channelMedianViews`, and surface `> 2.5x` outliers in morning Finds with *"Why this popped + 3 angles adapted to your voice."*
  2. **Auto YouTube Analytics Pull + Dynamic Insights:** Replace/augment the 3 hardcoded rules in `src/domain/insights.ts` with automatic YouTube Analytics OAuth ingestion (views, CTR, average view duration) that tags top-performing pieces inside the **Living Voice Corpus** so future scripts weight winning hooks and structures higher.

---

### Kill List (Cut or Freeze for the Next 30 Days)

1. **FREEZE Native SwiftUI iOS App (`ios/`):** Maintaining React + Electron + PWA (`/m`) + native SwiftUI before Desktop flow and retention are nailed splits engineering velocity in half. Keep `/m` PWA working as-is and freeze `ios/` until Desktop has ≥ 20 retained weekly creators.
2. **CUT Multi-Niche / Text-First Scope from Onboarding & Defaults:** Remove Medium, long-form Articles, LinkedIn-first, and Photo-only workflows from first-run onboarding and primary templates. Focus 100% on **YouTube + vertical short-form video creators** so every prompt, tab, and example feels bespoke.
3. **STOP Adding More Developer CLI Providers:** Phase 3b (`Claude`, `Codex`, `Antigravity`) is done. Do not spend cycles adding Ollama, OpenRouter, etc. until non-developer creators can connect their existing Claude/GPT/Gemini cleanly inside the GUI.
4. **KILL Capacity Tables & Days-Off Setup in First Run:** Keep capacity math in **Workspace › Planning** for Week 2 power users; never gate Day-1 activation behind configuring weekly hours or holiday dates.
5. **KILL Manual `"I posted it"` Gatekeeping:** Never block analytics, voice learning, or board flow behind requiring creators to remember to tap `"I posted it"` on their phone.

---

## Future Optional Freemium Note (Post-PMF Only)

When/if monetization is explored later, **keep AI completely transparent and BYO-first (never sell opaque "credits")**. If a paid tier is ever introduced, price only clear, optional infrastructure conveniences as a flat monthly add-on—such as:
- Encrypted cloud sync between Mac and remote iPhone (outside home Wi-Fi),
- Hosted social scraping for platforms without free public APIs (TikTok/Instagram outlier tracking), or
- Multi-seat editor/team collaboration workspaces.

The core local Mac app, BYO-AI control, Living Voice Corpus, and NLE exports stay **free and open-source**.

---

## Validation Gate (After P0.1–P0.4, Before P1)

Test with **5 full-time Indonesian YouTube/Reels creators** (Mac + Premiere/CapCut/Resolve users) with zero verbal hand-holding:
1. **Zero-Terminal Setup:** Can ≥ 4/5 connect their own Claude / OpenAI / Gemini account and run the agent in < 60 seconds without opening Terminal?
2. **TTFM:** Do ≥ 4/5 reach a Packaging (Title/Thumbnail) + Hook + Script they would genuinely consider filming in < 3 minutes?
3. **Bahasa Indonesia Voice Quality:** Do ≥ 4/5 say the output sounds naturally spoken rather than stiff AI translation—and immediately notice improvement after editing 2–3 pieces once P1.1 lands?
