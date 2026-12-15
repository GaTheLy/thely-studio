# Phase 3: The Agent for Real (and Installable Mac App) — Implementation Plan

**Goal:** Replace the scripted mock agent in the Mac desktop app with the creator's own Claude Code behind a multi-provider `AgentProvider` interface and universal `cde-mcp` server (ready for Phase 3b's Codex & Gemini providers), keep all 14 product rules, receipts, and safe Undo intact, and package CDE as a free local Mac `.dmg` (with optional Apple signing/notarisation via env vars).

**Spec:** [2026-12-15-phase3-real-agent-design.md](../specs/2026-12-15-phase3-real-agent-design.md)
**Roadmap:** [docs/ROADMAP.md](../../ROADMAP.md) (Milestones P3.1–P3.6; followed by Phase 3b)
**Branch:** `phase3-real-agent` (one commit per milestone; product owner decides when to merge to `main`).

## Approved New Dependencies (Pinned)

| Package | Version | Role |
|---|---|---|
| `@anthropic-ai/claude-agent-sdk` | `0.3.347` | Wraps installed Claude Code CLI (`stream-json`, session `--resume`, MCP wiring, plan + API-key auth). |
| `@modelcontextprotocol/sdk` | `1.32.2` | Official MCP SDK for building `cde-mcp` (stdio MCP server exposing all 17 CDE tools). |
| `electron-builder` | `26.18.0` | Dev dependency: builds double-clickable Mac `.dmg` with optional Apple signing/notarisation via env vars. |

*(No `node-pty` in Phase 3. Workspace › Setup › Advanced › Terminal shows a live structured tool/event log.)*

## Global Constraints

- One milestone at a time: after each, run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run build:app`, verify, commit, summarize (including calls made and cost if wrong), and wait for go-ahead.
- Keep the browser demo (`npm run dev`) working against the scripted mock agent.
- Keep `CDE_AGENT=mock` env flag in the Mac app for offline testing without burning Claude usage.
- Enforce Product Rules 1–14 in code (Rule 2: never overwrite user-edited fields; Rule 3: receipts + Undo; Rule 4: proposals never auto-create pieces; Rule 10: analytics grounded in real CDE data only; Rule 14: developer details hidden in Setup › Advanced).
- One fresh reviewer checks the whole `phase3-real-agent` branch at the end of P3.6 before merge.

---

### Task 1 (P3.1): Complete Local HTTP API (All 17 Tools) + Real Mac Date

**Goal:** Expose all 17 named tools from `AGENT_TOOLS` over our token-protected Local HTTP API (`127.0.0.1`), enforcing Product Rules 1–14, receipts, and Undo, and switch the Mac app to use the real Mac date on user workspaces (keeping fixed `2026-12-12` only when demo seed data is loaded).

**Files to create / update:**
- `src/domain/types.ts` & `src/api/mock/seed/`: track `meta.demoClock?: boolean` (`true` on `seedDb()`, `undefined` on `emptyDb()`).
- `electron/main/clock.ts`: `localIsoDate()` returning today's real Mac `YYYY-MM-DD`; `serviceToday(store)` returning `MOCK_TODAY` when `meta.demoClock` is true, else `localIsoDate()`.
- `electron/main/httpTools.ts`: clean dispatch module implementing all 17 tools in `AGENT_TOOLS` (`research_topic`, `save_find`, `propose_plan`, `make_pieces`, `suggest_ideas`, `write_brief`, `create_content`, `add_output`, `reschedule`, `save_draft`, `suggest_edit`, `propose_variations`, `set_shot_list`, `set_cut_list`, `add_task`, `enter_results`, `get_analytics`), reusing `src/api/mock/tools*.ts` and `src/domain/`.
- `electron/main/httpApi.ts`: wire `httpTools.ts` so `POST /tools/:name` supports all 17 tools cleanly.
- `electron/main/httpApi.test.ts`: test coverage for all 17 tools (receipts, Undo, Rule 2 suggest-not-overwrite, Rule 4 proposals never auto-creating pieces, Rule 10 read-only analytics) + real date vs demo date.

**Done when:** Every one of the 17 tools has an HTTP API test verifying its receipt, Undo, and rule checks, and `today()` returns the real Mac date on an empty/user workspace vs `2026-12-12` on demo data.

---

### Task 2 (P3.2): `cde-mcp` Stdio MCP Server

**Goal:** Build the standalone stdio MCP server (`electron/mcp/index.ts`) using `@modelcontextprotocol/sdk`, reading `<userData>/api.json` (via `CDE_API_INFO`) and exposing all 17 CDE tools with clear schemas for Claude Code (and future Codex/Gemini in Phase 3b).

**Files to create / update:**
- `package.json`: pin `@modelcontextprotocol/sdk@1.32.2`.
- `electron/mcp/index.ts`: stdio MCP server registering all 17 tools and calling `POST http://127.0.0.1:<port>/tools/:name` with Bearer auth from `api.json`.
- `electron.vite.config.ts`: build `electron/mcp/index.ts` to `out/mcp/index.js`.
- `electron/mcp/mcp.test.ts`: end-to-end stdio MCP client test that launches `cde-mcp`, lists all 17 tools, invokes `reschedule`, verifies SQLite updated + receipt created, and Undoes it.

**Done when:** An automated MCP client test starts `cde-mcp` over stdio, lists all 17 tools, calls `reschedule`, and verifies the SQLite row moved and the receipt + Undo appear.

---

### Task 3 (P3.3): `AgentProvider` Interface + `ClaudeProvider` (Your Claude Plan)

**Goal:** Wire the real Claude Code CLI into Electron's main process behind a multi-provider `AgentProvider` interface (T3 Code pattern), with per-thread sessions persisted in SQLite (`--resume`), strict tool allowlist (`mcp__cde__*` + `WebSearch` + `WebFetch`), streaming replies, `Stop`, sign-in detection in Setup, live structured tool log in Advanced › Terminal, and `CDE_AGENT=mock` fallback.

**Files to create / update:**
- `package.json`: pin `@anthropic-ai/claude-agent-sdk@0.3.347`.
- `electron/main/db/schema.ts` + new Drizzle migration: add `agent_sessions` table (`thread TEXT PRIMARY KEY`, `provider TEXT NOT NULL`, `session_id TEXT NOT NULL`, `updated_at TEXT NOT NULL`).
- `electron/main/agent/provider.ts`: `AgentProvider` interface (`sendMessage`, `stop`, `checkStatus`), `AgentRuntimeEvent`, and `MockProvider` wrapper.
- `electron/main/agent/claudeProvider.ts`: implements `AgentProvider` via `@anthropic-ai/claude-agent-sdk` (macOS GUI `PATH` resolution, per-thread `--resume`, `cde-mcp` wiring, strict `allowedTools` disabling `Bash`/`Edit`/`Write`, abort on `stop()`).
- `electron/main/agent/context.ts`: builds compact workspace + active thread context preamble for the agent.
- `electron/main/service.ts` & `src/api/types.ts` & `src/screens/workspace/SetupTab.tsx` & `src/shell/agent/TerminalLog.tsx`: wire live provider status check, real agent replies, and live structured tool log.
- `electron/main/agent/claudeProvider.test.ts`: unit tests for session persistence, allowlist config, context building, and error handling.

**Done when:** Asking the real Claude Code agent in the Mac app to reschedule a post, draft a caption, or propose a week works end to end—with receipts, Undo, and thread memory surviving restarts.

---

### Task 4 (P3.4): API-Key Mode (Pay Per Use)

**Goal:** Wire Workspace › Setup › "API key" mode through the same `ClaudeProvider` (reading `ANTHROPIC_API_KEY` from the user's environment or Claude Code config—CDE never stores the key in SQLite), with clear creator-friendly error messages when the CLI isn't installed, not signed in, or hits a rate limit.

**Files to create / update:**
- `electron/main/agent/claudeProvider.ts`: support `mode: 'plan' | 'api-key'` status check and clean error translation.
- `src/screens/workspace/SetupTab.tsx`: live "Check sign-in" / environment status for both modes.
- Tests covering mode switching and error messages.

**Done when:** Switching between "Your Claude plan" and "API key" in Setup updates status accurately and runs cleanly in both modes.

---

### Task 5 (P3.5): Installable Mac `.dmg` Packaging

**Goal:** Package CDE into a double-clickable local Mac `.dmg` using `electron-builder`, with `asarUnpack` for `out/mcp` and Drizzle migrations, macOS GUI `PATH` lookup for `claude`, and optional Apple Developer signing & notarisation wired via environment variables.

**Files to create / update:**
- `package.json`: pin `electron-builder@26.18.0`, add `dist:mac` script.
- `electron-builder.yml`: macOS `.dmg` config, `appId`, `productName: CDE`, `asarUnpack`, optional `notarize` when `APPLE_ID` + `APPLE_APP_SPECIFIC_PASSWORD` + `APPLE_TEAM_ID` are set.
- `electron/main/db/sqliteStore.ts` & `electron/main/agent/claudeProvider.ts`: resolve unpacked `asar.unpacked` paths cleanly when `app.isPackaged` is true.

**Done when:** `npm run dist:mac` produces `release/CDE-*.dmg`, and launching the packaged `CDE.app` opens the Board, persists SQLite in `~/Library/Application Support/CDE/`, and runs `cde-mcp` + Claude Code cleanly.

---

### Task 6 (P3.6): Docs, Full Phase 3 Verification, and Branch Review

**Goal:** Update `CLAUDE.md`, `DOMAIN.md`, `PRODUCT.md`, `ROADMAP.md`, and `HANDOVER.md`, verify both the packaged `.dmg` app and the browser demo (`npm run dev`), and run one fresh reviewer over the entire `phase3-real-agent` branch before merge.

**Done when:** Typecheck, lint, tests, browser build, Electron build, and `.dmg` build all pass, and the full walk works in the installed Mac app.
