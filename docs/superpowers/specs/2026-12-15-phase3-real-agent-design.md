# Phase 3: The Agent for Real (and Installable Mac App)

Date: 15 December 2026. Status: **approved by the product owner** (including its 3 new dependencies: `@anthropic-ai/claude-agent-sdk`, `@modelcontextprotocol/sdk`, and `electron-builder`). Plan: `docs/superpowers/plans/2026-12-15-phase3-real-agent.md`.

## Decisions already made

- **Auth sequencing:** Claude Code CLI first (using your existing Claude plan), then API-key mode as a later milestone in Phase 3.
- **Thread memory:** One Claude Code session per CDE thread (`ideas`, `board`, `idea:<id>`, `piece:<id>`), persisted in SQLite and resumed on demand (`--resume`).
- **Multi-provider architecture (T3 Code pattern):** One `AgentProvider` interface in Electron's main process + a universal `cde-mcp` server over our Local HTTP API, so **Phase 3b** can plug in GPT / Codex and Gemini / Antigravity without rewriting CDE's tools, receipts, or Undo.
- **No `node-pty` in Phase 3:** Workspace › Setup › Advanced › Terminal shows a live structured tool/event log (like Phase 1, now driven by real tool calls). Creators sign in to Claude Code in their normal Mac Terminal and CDE checks sign-in status cleanly.
- **Tool safety guardrail:** Allow **CDE's 17 MCP tools + web search/fetch only** (disable Claude Code's built-in `Bash`, `Edit`, `Write`). Every change to CDE data goes through named tools with a receipt and safe Undo.
- **Today's date & offline testing:** Real Mac system date for your own workspace; fixed `2026-12-12` only when demo seed data is loaded; `CDE_AGENT=mock` environment flag for offline testing without burning Claude usage.
- **Installable Mac `.dmg`:** Free local double-clickable `.dmg` via `electron-builder` as the final milestone of Phase 3, with optional Apple Developer signing & notarisation wired via environment variables (zero cost today, zero rework when distributing publicly).

## New dependencies (for approval)

Per `CLAUDE.md`, large dependencies need approval before installing:

| Package | Version | What it does | Why picked | Alternatives skipped |
|---|---|---|---|---|
| `@anthropic-ai/claude-agent-sdk` | `0.3.347` | Official Anthropic SDK wrapping your installed Claude Code CLI over structured JSON streaming (`stream-json`), session `--resume`, and MCP config. | Same approach as T3 Code: clean chat streaming, exact tool-call events, supports both your Claude plan login and API-key mode through one code path. | Raw `node-pty` terminal scraping (fragile when CLI formatting changes); hand-rolling `stream-json` parsing (reinvents the SDK). |
| `@modelcontextprotocol/sdk` | `1.32.2` | Official TypeScript SDK for building `cde-mcp`, a stdio MCP server exposing CDE's 17 tools. | MCP is universal across Claude Code, OpenAI Codex, and Gemini CLI—ready for Phase 3b out of the box. | Hand-written JSON-RPC over stdio (error-prone). |
| `electron-builder` | `26.18.0` | Packages the built `electron-vite` app into a double-clickable Mac `.dmg` (dev dependency). | Mature macOS `.dmg` support, native module handling (`better-sqlite3`), and built-in env-var hooks for Apple signing & notarisation. | Electron Forge (would replace our working `electron-vite` setup). |

## Architecture

```mermaid
flowchart LR
  subgraph W["Windows (renderer, React)"]
    UI["Mac & Phone screens (unchanged)"]
    LOG["Advanced > Terminal (live structured tool log)"]
  end
  BR["Preload Bridge (cde:call / cde:event)"]
  UI <--> BR
  LOG <--> BR
  subgraph M["Main Process (Node)"]
    SVC["CdeService + SQLite + Drizzle"]
    PROV["AgentProvider interface"]
    CLAUDE["ClaudeProvider (@anthropic-ai/claude-agent-sdk)"]
    FUT["Phase 3b: CodexProvider, GeminiProvider"]
    HTTP["Local HTTP API (127.0.0.1 + token, all 17 tools)"]
    BR <--> SVC
    SVC --> PROV
    PROV --> CLAUDE
    PROV -. "Phase 3b" .-> FUT
    HTTP --> SVC
  end
  MCP["cde-mcp (stdio MCP server, 17 tools)"]
  CLAUDE -- "spawns stdio" --> MCP
  FUT -. "spawns stdio" .-> MCP
  MCP -- "HTTP + Bearer token (api.json)" --> HTTP
```

### How one message flows (end to end)

1. Creator sends a message in a thread (e.g. `piece:morning-routine` or `board`).
2. `CdeService` saves the user message in SQLite, emits `{ type: 'agent', thread, state: 'working' }`, and calls `provider.sendMessage(thread, text, context)`.
3. `ClaudeProvider` looks up the thread's saved `sessionId` in SQLite (`app_state` / `agent_sessions` table), builds a compact context preamble (today's date, studio name, brand voice, active piece/idea summary), and runs the Claude Agent SDK with:
   - `resume: sessionId` (if this thread already has one),
   - `mcpServers: { cde: { command: ..., args: [cdeMcpPath] } }`,
   - `allowedTools`: the 17 `mcp__cde__*` tools + `WebSearch` + `WebFetch` (`Bash`, `Edit`, `Write` disabled).
4. Whenever Claude calls a `cde-mcp` tool (e.g., `reschedule`, `save_draft`, `propose_plan`, `suggest_edit`), `cde-mcp` reads `<userData>/api.json` and calls `POST http://127.0.0.1:<port>/tools/:name` with the Bearer token.
5. `CdeService` runs the domain rules, writes atomically to SQLite, records an `AgentChange` with `before`/`after` patches (Product Rules 2 & 3), and broadcasts `changed` to all windows.
6. Streaming text and tool status events flow back to the UI; when the turn finishes, `ClaudeProvider` saves the final agent message (linking any `changeIds` created during the turn) and emits `{ type: 'agent', thread, state: 'idle' }`.

## Milestones (done-when for each)

1. **P3.1 Complete Local HTTP API (all 17 tools) + real date handling.**
   - Expand `electron/main/httpApi.ts` from 5 tools to all 17 named tools in `AGENT_TOOLS` (including `propose_plan`, `make_pieces`, `suggest_ideas`, `write_brief`, `suggest_edit`, `propose_variations`, `save_find`, `research_topic`, `create_content`, `add_output`, `set_cut_list`, `get_analytics`), each enforcing Product Rules 1–14, receipts, and Undo.
   - Real Mac system date for user workspaces; fixed `2026-12-12` only when demo seed data is active.
   - *Done when:* every one of the 17 tools has an HTTP API test verifying its receipt, Undo, and rule checks (e.g., Rule 2 suggest-not-overwrite, Rule 4 proposals never auto-creating pieces).

2. **P3.2 `cde-mcp` stdio MCP server.**
   - Build `electron/mcp/index.ts` using `@modelcontextprotocol/sdk`, built by `electron-vite` (or bundled alongside main), reading `api.json` (path passed via `CDE_API_INFO` env var) and exposing all 17 tools with crisp JSON schemas and creator-friendly descriptions.
   - *Done when:* an automated MCP client test starts `cde-mcp` over stdio, lists all 17 tools, calls `reschedule`, and verifies the SQLite row moved and the receipt + Undo appear.

3. **P3.3 `AgentProvider` interface + `ClaudeProvider` (your Claude plan).**
   - Define `AgentProvider` (`sendMessage`, `stop`, `checkStatus`, streaming events) and a `MockProvider` (used in browser demo and when `CDE_AGENT=mock`).
   - Implement `ClaudeProvider` with `@anthropic-ai/claude-agent-sdk`: per-thread `sessionId` persisted in SQLite (new Drizzle migration), strict tool allowlist (`mcp__cde__*` + `WebSearch` + `WebFetch`), streaming replies, `Stop` button support, and real sign-in detection in Workspace › Setup ("Signed in through Claude Code" vs. clear setup instructions).
   - Wire real live tool-call logs into Workspace › Setup › Advanced › Terminal.
   - *Done when:* asking the real Claude Code agent in the Mac app to reschedule a post, draft a caption, or propose a week works end to end—with receipts, Undo, and thread memory surviving app restarts.

4. **P3.4 API-key mode (pay per use).**
   - Wire Workspace › Setup › "API key" mode through the same `ClaudeProvider` (reading `ANTHROPIC_API_KEY` from the user's environment or Claude Code config—CDE never stores the key in SQLite, matching Setup copy).
   - Clear error messages in the thread if the CLI isn't installed, not signed in, or hits a rate limit.
   - *Done when:* switching between "Your Claude plan" and "API key" in Setup updates status accurately and runs cleanly in both modes.

5. **P3.5 Mac `.dmg` packaging (local free build + optional signing/notarisation).**
   - Configure `electron-builder` (`electron-builder.yml` + `npm run dist:mac`), bundle `out/main`, `out/preload`, `out/renderer`, `out/mcp`, Drizzle migrations, and `better-sqlite3` cleanly inside `CDE.app`.
   - Wire optional Apple Developer signing & notarisation via env vars (`CSC_LINK`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`) so local builds work for free today and signed distribution works with zero code changes later.
   - *Done when:* `npm run dist:mac` produces a double-clickable `CDE-*.dmg`, dragging `CDE.app` out and launching it opens the Board, persists SQLite in `~/Library/Application Support/CDE/`, and runs `cde-mcp` + Claude Code cleanly.

6. **P3.6 Docs, full Phase 3 verification, and branch review.**
   - Update `CLAUDE.md`, `DOMAIN.md`, `PRODUCT.md`, `ROADMAP.md`, and `HANDOVER.md`; verify both the `.dmg` app and the browser demo (`npm run dev`); run one fresh branch review.
   - *Done when:* typecheck, lint, tests, browser build, Electron build, and `.dmg` build all pass, and the full walk works in the installed Mac app.

## What comes right after: Phase 3b — More AI providers

Once Phase 3 is merged, **Phase 3b** adds **GPT / Codex** (`CodexProvider`) and **Gemini / Antigravity** (`GeminiProvider`) behind the exact same `AgentProvider` interface + `cde-mcp`, plus a provider selector in Workspace › Setup.

## Risks

- **Claude Code CLI path inside a packaged `.dmg`:** macOS GUI apps launched from Finder don't inherit the user's shell `PATH` (where Homebrew/nvm/Claude Code live). *Mitigation:* resolve common paths (`/opt/homebrew/bin`, `~/.local/bin`, `/usr/local/bin`) or read the user's login shell `PATH` once at startup.
- **Bundling `cde-mcp` and migrations inside `asar`:** Child processes can't execute files directly inside an `asar` archive. *Mitigation:* mark `out/mcp` and `electron/main/db/migrations` as `asarUnpack` in `electron-builder.yml`.
- **Proposal cards from a real LLM:** A real LLM might try to create pieces directly instead of proposing them. *Mitigation:* `make_pieces` is NOT exposed as an autonomous write for unapproved ideas—only `propose_plan` creates the editable Proposal card, and clicking **Make** in the UI triggers `make_pieces` (enforcing Product Rule 4 in code, not just prompts).
