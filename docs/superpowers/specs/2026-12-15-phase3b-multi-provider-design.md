# Phase 3b: More AI Providers (Claude Code, OpenAI Codex, Google Antigravity)

Date: 15 December 2026. Status: **approved by the product owner**. Plan: `docs/superpowers/plans/2026-12-15-phase3b-multi-provider.md`.
Zero new npm dependencies — both `codex` and `agy` run via Node's built-in `child_process.spawn` in structured JSONL streaming mode, sharing Phase 3's `AgentProvider` interface, `cde-mcp` (`out/main/mcp.mjs`), 17-tool Local HTTP API, live turn activity indicator, receipts, and safe Undo.

## Decisions agreed

- **Three providers in Phase 3b:**
  1. **Claude Code** (`claude` — already built in Phase 3)
  2. **OpenAI Codex** (`codex` — `codex exec --json` / `codex exec resume`)
  3. **Google Antigravity** (`agy` — `agy -p --output-format stream-json --resume`)
- **Where creators switch providers:**
  - **Workspace › Setup:** Choose the active provider (Claude Code, Codex, or Antigravity) with live install/sign-in status and **Check again**. (Claude Code keeps its "Your Claude plan / API key" sub-choice; Codex and Antigravity use their own CLI sign-in / env keys.)
  - **Agent Panel header:** A compact, quiet provider selector right in the header so you can switch providers mid-session without leaving your piece, idea, or board.
  - **Status Bar:** Shows the active provider's name and live status dot (e.g., `Codex · ready`, `Antigravity · ready`, `Claude Code · your plan`).

## How each provider runs securely

Every provider shares the same four safety guardrails:
1. **Isolated `cwd`:** Runs inside `~/Library/Application Support/CDE/agent-workspace` (empty sandbox folder—never your code repos, never next to `cde.sqlite` or `api.json`).
2. **Universal `cde-mcp`:** Every provider spawns the exact same bundled `out/main/mcp.mjs` (`ELECTRON_RUN_AS_NODE=1`) talking over `127.0.0.1` + Bearer token to our 17-tool Local HTTP API.
3. **Write guardrails & Product Rules 1–14:**
   - **Claude Code:** `allowedTools` (16 `mcp__cde__*` + `WebSearch` + `WebFetch`), `disallowedTools` (`mcp__cde__make_pieces`, `Bash`, `Edit`, `Write`, etc.).
   - **OpenAI Codex:** `codex exec --json --skip-git-repo-check --ignore-user-config --ignore-rules -s read-only` with inline `-c mcp_servers.cde.*` overrides (read-only sandbox prevents shell/file writes while allowing MCP tool calls).
   - **Google Antigravity:** `agy -p --output-format stream-json --sandbox --disable-slash-commands --settings <json>` passing `mcpServers.cde` for that session only (never saved to user's global `agy` config).
   - **Server-side Product Rule 4 check:** `httpTools.ts` keeps `make_pieces` disabled unless called with `approved: true` (or via IPC `chooseOption`), so no provider can bypass user approval on a Proposal card!
4. **Per-thread session memory:** SQLite's `agent_sessions` table already keys sessions by `(thread, provider)` (`claude`, `codex`, `antigravity`), so switching providers on a thread never corrupts another provider's session ID, and stale sessions auto-clear and retry once fresh.

## Architecture

```mermaid
flowchart LR
  UI["Agent Panel switcher & Setup"] --> IPC["CdeApi (updateSettings / getAgentStatus)"]
  IPC --> REG["ProviderRegistry (electron/main/agent/registry.ts)"]
  REG --> CL["ClaudeProvider (claude)"]
  REG --> CX["CodexProvider (codex exec --json)"]
  REG --> AG["AntigravityProvider (agy -p --output-format stream-json)"]
  CL --> MCP["cde-mcp (out/main/mcp.mjs)"]
  CX --> MCP
  AG --> MCP
  MCP --> HTTP["Local HTTP API (127.0.0.1 + token)"]
  HTTP --> DB[("SQLite + Undo")]
```

## Milestones (done-when for each)

1. **P3b.1 Provider Registry & Settings model.**
   - Add `provider: 'claude' | 'codex' | 'antigravity'` to `Settings['agent']` (default `'claude'`, backwards-compatible with existing SQLite rows).
   - Add `ProviderRegistry` in `electron/main/agent/registry.ts` routing `runTurn`, `stop`, and `checkStatus` to the selected provider, plus `getAllAgentStatuses()` so Setup/Agent Panel can show which CLIs are installed.
   - Tighten server-side Product Rule 4 check on `make_pieces` in `httpTools.ts` so neither Codex nor Antigravity can create unapproved board pieces via MCP.
   - *Done when:* existing Claude tests + new registry tests pass, and existing SQLite DBs upgrade seamlessly with default `'claude'`.

2. **P3b.2 OpenAI Codex Provider (`CodexProvider`).**
   - Implement `electron/main/agent/codexProvider.ts`: executable lookup (`~/.local/bin/codex`, `/opt/homebrew/bin/codex`, `PATH`), `codex exec --json` + `codex exec resume <id> --json`, inline `-c mcp_servers.cde.*` wiring, read-only sandbox, live `activityForTool` events, `AbortController` kill on Stop, stale session recovery, and plain-English error translation.
   - Unit tests (`codexProvider.test.ts`) for CLI arg builder, JSONL stream parser, session extraction, activity mapping, and error messages.
   - *Done when:* Codex answers inside CDE, calls `cde-mcp` tools with live activity + receipts + Undo, and remembers the thread across restarts.

3. **P3b.3 Google Antigravity Provider (`AntigravityProvider`).**
   - Implement `electron/main/agent/antigravityProvider.ts`: executable lookup (`~/.local/bin/agy`, `/opt/homebrew/bin/agy`, `PATH`), `agy -p --output-format stream-json --sandbox --disable-slash-commands --settings <json>` + `--resume <id>`, `cde-mcp` wiring, live `activityForTool` events, `AbortController` kill on Stop, stale session recovery, and plain-English error translation.
   - Unit tests (`antigravityProvider.test.ts`) for CLI arg builder, JSONL stream parser, session extraction, activity mapping, and error messages.
   - *Done when:* Antigravity answers inside CDE, calls `cde-mcp` tools with live activity + receipts + Undo, and remembers the thread across restarts.

4. **P3b.4 Multi-provider UI (Setup + Agent Panel + StatusBar), docs & branch review.**
   - Update Workspace › Setup (`SetupTab.tsx`) with provider selection (Claude Code, OpenAI Codex, Google Antigravity) + live status + **Check again**.
   - Add a compact provider selector in `AgentPanel.tsx` header (using `src/ui` `Select` / tokens, hidden in browser demo or kept functional on mock).
   - Update `StatusBar.tsx` to show the active provider name + status dot.
   - Update `CLAUDE.md`, `ROADMAP.md`, `HANDOVER.md`, verify all 3 providers, and run one fresh branch review.
   - *Done when:* switching between Claude Code, Codex, and Antigravity works from both Setup and the Agent Panel, all tests/lint/typecheck/builds pass, and the branch review is clean.
