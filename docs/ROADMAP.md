# CDE roadmap

## Phase 1: frontend with a mock backend (done, 15 Dec 2026)

Work through the milestones in order. At the end of each one: run typecheck, lint and tests, open the app in the browser and check the screens you touched, then stop and give a short summary of what's done, what you decided, and anything you need from me. Don't start the next milestone until I say so.

### M0. Foundation
- Vite + React + TS strict + Tailwind + React Router + TanStack Query + Vitest + ESLint. Scripts from `CLAUDE.md`.
- `tokens.css` and the Tailwind theme from `docs/DESIGN.md`. Geist and Geist Mono via Fontsource.
- App shell: sidebar, status bar, agent panel slot, routes for every screen, each showing an `EmptyState` "Coming in M…".
- Done when: the app runs, navigation works, no raw colours exist outside the token files.

### M1. UI kit
- Every component listed in `docs/DESIGN.md`, plus a `/kit` route that shows each one in every state (a living style guide).
- Done when: `/kit` covers every component and state, all keyboard reachable, and screens can be built without new styles.

### M2. Domain and mock backend
- `src/domain/types.ts` and the pure rules in `docs/DOMAIN.md`, with unit tests (planner: Christmas, the 3 Jan long video, edits 28 to 30, 11 of 12 h; link order; estimated times with pins; slips; insights threshold).
- `CdeApi`, the mock implementation, localStorage persistence, latency, undo, subscribe, reset (seed and empty).
- Seed data exactly as in `docs/DOMAIN.md`.
- Query hooks with invalidation on db events.
- Done when: tests pass and a tiny debug page (`/debug`) can list pieces, outputs and changes and undo a change.

### M3. Board and calendar
- Board with Next 7 days, six columns, output chips, filters, and keyboard plus mouse drag.
- Calendar month view: one item per output, outlined work blocks, days off, the unscheduled tray, drag to reschedule.
- Agent panel wired to the board thread, with `reschedule` working end to end, including its receipt and Undo.
- Done when: moving the morning routine video on the calendar updates the board and Next 7 days, and Undo puts it back.

### M4. Ideas
- Finds with reasons, chat, Research progress, then a brief, then "Fill my week": the agent's proposal card (capacity, rows you can change, the overload choice), Make, then queued, with Undo.
- Done when: the flow works with the scripted agent, and "Fill my week" → Make 4 creates 4 pieces, 7 posts and the shoot and edit blocks on the calendar, with nothing on 25 or 31 Dec, and Undo removes it all.

### M4b. Ideas workspace
- Strategy (pillars, guardrails) in Workspace > Content.
- Idea list with lists, filters and the Finds tab; idea pages with notes, research and their own agent thread (research).
- Done when: asking for ideas creates a list; one idea gets sources and a reading list through its thread; making ideas creates pieces with prep tasks on the calendar, and Undo removes it all.

### M5. Piece: script and shot list
- Piece header and tabs (by format). Script in Doc, Two columns and Timed styles; editable blocks, sections, estimated and pinned times, tracked changes and review, suggestions on user-edited blocks, comments sent to the agent, hook options, versions.
- Shot list: editable table, framing select, groups, reorder, takes, suggestions from script changes, "Make a shot list" from doc notes, the pin-comment task created from a script line.
- Done when: switching style back and forth loses nothing, and an agent rewrite never changes a block the user typed in.

### M6. Edit, publish kit, results
- Edit tab: B-roll from shots, the hand-off (B-roll list as CSV or print), export slots, footage, and the slip banner with options.
- Publish kit for video and for articles, the teaser link-order fix, after-posting tasks, "Set N reminders".
- Results entry and insights with their basis.
- Done when: the morning routine piece goes from Editing to Published using only the UI, and its posts move from reminder-set to posted.

### M7. Workspace and first run
- Workspace in three tabs (Content, Planning, Setup), Advanced in Setup (terminal toggle, tool count, reset, start empty).
- First run on an empty db, with starting guesses labelled.
- Done when: "Start empty" puts you on first run, and choices there change the template defaults.

### M7b. One flow
- Ideas to the board through one door, Make it (by hand, or an agent proposal you approve); no plans and no New piece; everything the agent adds can be changed by hand. Design: `docs/superpowers/specs/2026-12-13-one-flow-design.md`.
- Done when:
  - an idea goes New idea → notes → Make it (short + carousel, dates suggested inside the week's hours) → two pieces in Queued with posts, blocks and prep tasks, and Undo removes all of it;
  - "Fill my week" shows a proposal card; changing a row's date, unticking one row and pressing Make creates the rest with one receipt, and Undo removes them;
  - a request that overloads the week offers choices including "make it anyway", and changes nothing until one is picked;
  - research, lists and thumbnail concepts the agent added can be edited, added to and removed by hand, with Undo;
  - no route, button or copy mentions a plan as a thing; there is no New piece button; the sidebar counts ideas;
  - with "Start empty", the flow works without the agent from New idea to a published post;
  - typecheck, lint and tests pass; checked at 1440 × 900 and 1280 × 800.

### M8. Phone routes
- `/m/capture`, `/m/share`, `/m/shoot` (today's shoot), `/m/shoot/:pieceId`, `/m/today` at 390 px, using the same mock db. M8b replaced these three tabs; the old addresses redirect.
- Done when: keeping a take on the phone route shows "take N of M" on the desktop shot list and in the Edit tab.

### M8b. Phone app
- The phone as CDE on a smaller screen: tabs Today, Ideas, Board, Calendar, Agent, a + sheet (New idea, Save a link, New chat), the Mac's idea and piece pages stacked, the agent's threads at full screen, and the "Mac asleep" demo. Phone screens hold layout only. Design: `docs/superpowers/specs/2026-12-14-phone-app-design.md`; checklist: `docs/PRODUCT.md` §7.
- Done when:
  - on the phone, a slipping piece shows in Today's "needs you", and picking one of its options there (at the top of its piece page) changes the piece as it does on the Mac;
  - on the phone, the Fill my week proposal in Today's "needs you" opens its thread; changing a row's date there and pressing Make creates the pieces, and the Mac's board shows them with one receipt;
  - a chat started on the phone from an idea shows in that idea's panel on the Mac, and the other way round;
  - with the Mac asleep, a message sent from the phone shows "Waiting for your Mac", and is answered after waking it;
  - an idea's notes, a script block and a caption edited on the phone show on the Mac in the other window without a reload;
  - a date changed on the phone's Calendar runs the same checks as dragging on the Mac: a teaser moved before its video goes through on both, and the piece's Publish kit flags the link order with the agent's fix (rule 9);
  - every screen works with the seed data and with Start empty; hit targets at least 44 px; typecheck, lint and tests pass; checked at 390 px wide, and the Mac screens still at 1440 × 900 and 1280 × 800.

### M9. Polish pass
- Consistency audit across every screen against `docs/DESIGN.md`, empty and loading states, keyboard pass, copy pass. Plan: `docs/superpowers/plans/2026-12-14-m9-polish.md`.
- Done:
  - shared parts in `src/ui`: `TextLink`, `BackLink`, `Disclosure`, `EmptyState size="sm"` and `LoadError`, a `Sheet` footer with Cancel and `data-autofocus`, `PageHeader` `back`, `TabPanel`; a "Page layout" section in DESIGN.md;
  - a failed load shows "Couldn't load this" with Reload instead of an endless skeleton; a failed save always shows a toast (one, never two); removed or unknown pages offer a way back, on the Mac and the phone;
  - keyboard: the ink focus outline everywhere, tab panels tied to their tabs, toasts announced and their Undo on Alt+Z, Enter or Space on calendar entries and tray chips;
  - empty states that say what to do next (calendar, results, edit, finds, phone Today and piece tabs), no "0 of 0" counts;
  - the phone: a short week title, a narrow script gutter, truncated rows, one back-link style, chat-like voice lines;
  - copy: one set of terms ("your Mac", "out", "Publish kit"), counts that pluralise, no developer words in errors, no "yet" about posting.
- Left for later (small, recorded in the M9 ledger and summary): hand-built rows that could become `ListRow`/`PropertyList`/`AddRow`, half-step spacing classes, a few button labels ("Do this"), some keyboard hints for drags on the board.

## Phase 2: desktop app and real data (done, 15 Dec 2026)

Design (approved 15 Dec 2026): `docs/superpowers/specs/2026-12-15-phase2-desktop-design.md`. Plan: `docs/superpowers/plans/2026-12-15-phase2-desktop.md`. Stack: Electron + electron-vite, SQLite through better-sqlite3 + Drizzle, one typed IPC channel, a local HTTP API on 127.0.0.1, real Mac folders and disk exports. Started from the terminal; no `.dmg` in this phase.

### P2.1. The Mac window (done)
- Electron 45 + electron-vite 6: native Mac window (`1440 × 900`) loading today's screens with `HashRouter`, plus **Window → Open Phone Window** (`/m` at 390 px). `npm run dev` still runs the browser demo.

### P2.2. The backend moves into the app (done)
- `CdeService` runs the store, tools, and scripted agent in the main process; windows reach them through the sandboxed preload bridge (`cde:call`, `cde:event`, `cde:today`) with live cross-window sync.

### P2.3. Real storage (done)
- SQLite (`<userData>/cde.sqlite`, WAL mode) with 14 Drizzle tables and auto-applied migrations; every write, receipt, Undo, and reset runs in one atomic transaction; Undo still refuses to lose user edits.

### P2.4. The local door for the agent (done)
- Token-protected local HTTP API on `127.0.0.1` (random port, user-only `api.json` discovery file), running named agent tools (`reschedule`, `add_task`, `save_draft`, `set_shot_list`, `enter_results`) with live receipts and Undo in the agent panel; status shown in Workspace › Setup › Advanced.

### P2.5. Real files (done)
- Native macOS folder picker with remembered bookmarks, live `fs.watch` refresh on linked footage/photo folders, real file paths on drag-and-drop (`webUtils.getPathForFile`), and native save-dialog disk exports for B-roll CSVs.

### P2.6. Docs and the Phase 2 check (done)
- `CLAUDE.md`, `DOMAIN.md`, `PRODUCT.md`, `ROADMAP.md`, and `HANDOVER.md` updated; typecheck, lint, 171 tests, both builds, and full Mac app + browser walkthrough verified.

## Phase 3: the agent for real (done, 15 Dec 2026)

Design: `docs/superpowers/specs/2026-12-15-phase3-real-agent-design.md`. Plan: `docs/superpowers/plans/2026-12-15-phase3-real-agent.md`. Uses T3 Code's multi-provider architecture (`AgentProvider` interface + universal `cde-mcp` over our Local HTTP API), starting with Claude Code via `@anthropic-ai/claude-agent-sdk` (no `node-pty`), strict tool guardrails (`cde-mcp` + web search/fetch only), and a free local `.dmg` with optional Apple signing/notarisation.

### P3.1. Complete Local HTTP API (all 17 tools) and real date (done)
- Exposed all 17 `AGENT_TOOLS` over `127.0.0.1` (`httpTools.ts`) with Product Rules 1–14, receipts, and Undo; real Mac date for user workspaces (fixed `2026-12-12` only on demo data).

### P3.2. `cde-mcp` stdio MCP server (done)
- Built `cde-mcp` (`electron/mcp/`, compiled to `out/main/mcp.mjs`) using `@modelcontextprotocol/sdk`, reading `api.json` and exposing all 17 tools to any MCP-compatible CLI.

### P3.3. `AgentProvider` + `ClaudeProvider` (your Claude plan) (done)
- Multi-provider `AgentProvider` interface, `agent_sessions` SQLite table + migration for per-thread `--resume`, `ClaudeProvider` via `@anthropic-ai/claude-agent-sdk` with strict tool allowlist (`mcp__cde__*`, `WebSearch`, `WebFetch`; `Bash`/`Edit`/`Write` disabled), `Stop`, and `CDE_AGENT=mock` fallback.

### P3.4. API-key mode (done)
- Live plan / API-key status in Workspace › Setup and Status Bar via `getAgentStatus()` with **Check again**; `ANTHROPIC_API_KEY` read from environment only, never stored by CDE.

### P3.5. Installable Mac `.dmg` (done)
- Configured `electron-builder.yml` + `npm run dist:mac` building `release/CDE-0.1.0-arm64.dmg` with `asarUnpack` for `out/main/mcp.js` and Drizzle migrations, macOS GUI `PATH` lookup for `claude`, and optional Apple signing/notarisation via env vars.

### P3.6. Docs and the Phase 3 check (done)
- Updated `CLAUDE.md`, `DOMAIN.md`, `PRODUCT.md`, `ROADMAP.md`, and `HANDOVER.md`; verified packaged `CDE.app`, browser demo, 182 tests, and fresh branch review.

## Phase 3b: more AI providers (done, 15 Dec 2026)

Design: `docs/superpowers/specs/2026-12-15-phase3b-multi-provider-design.md`. Plan: `docs/superpowers/plans/2026-12-15-phase3b-multi-provider.md`. Zero new npm dependencies.

- **P3b.1** `ProviderRegistry`, backwards-compatible `settings.agent.provider`, and server-side Product Rule 4 check on `make_pieces`.
- **P3b.2** `CodexProvider` (`codex exec --json` / `resume`, read-only sandbox, inline `cde-mcp` config).
- **P3b.3** `AntigravityProvider` (`agy -p --output-format stream-json --sandbox --resume`, ephemeral `--settings` `cde-mcp` config).
- **P3b.4** Multi-provider switcher in Workspace › Setup, Agent Panel header, and Status Bar.

## Phase 4: research, media, phone

- **Phase 4a — Real Research (done, 15 Dec 2026):** Design: `docs/superpowers/specs/2026-12-15-phase4a-real-research-design.md`. Plan: `docs/superpowers/plans/2026-12-15-phase4a-real-research.md`. Scheduled morning feed checks (RSS, Atom, Reddit JSON, Hacker News, Google News, blog RSS auto-discovery; zero AI tokens) + **Check now** on Finds and Research topics, URL/title deduplication, `lastCheckedAt` on topics, and `<untrusted_finds>` data-only fencing in agent context.
- **Phase 4b — Media & Editor Handoff (done, 15 Dec 2026):** Design: `docs/superpowers/specs/2026-12-15-phase4b-media-handoff-design.md`. Plan: `docs/superpowers/plans/2026-12-15-phase4b-media-handoff.md`. Real clip durations & fps (`ffprobe` + macOS `mdls` fallback), live video/photo preview pane on Edit over secure read-only `cde-media://` with Range support, FCPXML (Final Cut / Resolve), Premiere XML, CapCut ordered folder export, native Electron Print, and real 48-hour screenshot reading via the active AI provider. Local `whisper.cpp` transcription and `sharp` photo cropping deferred to Phase 4b+.
- **Phase 4c — Phone Companion (done, 15 Dec 2026):** Design: `docs/superpowers/specs/2026-12-15-phase4c-phone-companion-design.md`. Plan: `docs/superpowers/plans/2026-12-15-phase4c-phone-companion.md`. Opt-in QR-paired Phone Companion server (`phoneServer.ts`) serving CDE's `/m` PWA over local Wi-Fi / Tailscale with 5-minute one-time pairing codes, `HttpOnly` cookie sessions, phone-safe method allowlist, live SSE sync (`src/api/remote.ts`), and instant Unpair in **Workspace › Setup › Phone**.
- **Phase 4d — Native iPhone App (SwiftUI) (done, 15 Dec 2026):** Design: `docs/superpowers/specs/2026-12-15-phase4d-ios-swiftui-design.md`. Plan: `docs/superpowers/plans/2026-12-15-phase4d-ios-swiftui.md`. Pure SwiftUI iOS 18+ app (`ios/CDE/CDE.xcodeproj`, zero third-party packages) with `AVFoundation` QR pairing, Keychain Bearer auth, live SSE sync, local `UNUserNotificationCenter` post/shoot reminders, Today copy+posted flow, quick Idea capture, Board/Script/Shot list filming mode, and native Agent chat with Pitch Cards, receipts + Undo, and Retry.

## Phase 5: accounts and posting

- Read analytics from connected accounts, so reasons can use real comment and view data.
- Optional direct posting where the platform's API allows it. Reminders remain the default.
