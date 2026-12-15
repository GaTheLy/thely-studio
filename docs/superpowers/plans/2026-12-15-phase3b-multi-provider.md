# Phase 3b: More AI Providers — Implementation Plan

**Goal:** Add **OpenAI Codex** (`codex`) and **Google Antigravity** (`agy`) alongside **Claude Code** behind Phase 3's `AgentProvider` interface and universal `cde-mcp` server—with zero new npm dependencies, strict sandboxing, per-thread SQLite sessions, live turn activity, receipts, and Undo, plus provider switching in Workspace › Setup and the Agent Panel header.

**Spec:** [2026-12-15-phase3b-multi-provider-design.md](../specs/2026-12-15-phase3b-multi-provider-design.md)
**Branch:** `phase3b-multi-provider` (one commit per milestone P3b.1–P3b.4; one fresh branch review at the end).

---

### Task 1 (P3b.1): Provider Registry, Settings Model & Rule 4 Hardening
- Add `AgentProviderId = 'claude' | 'codex' | 'antigravity'` to `src/domain/types.ts` and `provider?: AgentProviderId` on `Settings['agent']` (defaulting to `'claude'` for backwards compatibility with existing SQLite rows).
- Update `AgentStatus` in `src/api/types.ts` to support `'claude' | 'codex' | 'antigravity' | 'mock'`.
- Create `electron/main/agent/registry.ts` wrapping a map of `AgentProvider`s, dispatching `runTurn`, `stop`, and `checkStatus` based on `settings.agent.provider ?? 'claude'`.
- Harden `make_pieces` in `electron/main/httpTools.ts` + `electron/mcp/tools.ts`: block unapproved autonomous `make_pieces` calls over MCP (require `approved: true` only from CDE's UI flow, keeping `propose_plan` as the agent's planning door).
- Add unit tests for the registry and Rule 4 enforcement.
- Verify: `typecheck`, `lint`, `test`, `build`, `build:app`. Commit `P3b.1`.

### Task 2 (P3b.2): OpenAI Codex Provider (`CodexProvider`)
- Create `electron/main/agent/codexProvider.ts`:
  - `findCodexExecutable()` checking `PATH`, `~/.local/bin/codex`, `/opt/homebrew/bin/codex`, `/usr/local/bin/codex`.
  - `buildCodexArgs()`: `['exec', '--json', '--skip-git-repo-check', '--ignore-user-config', '--ignore-rules', '-s', 'read-only', '-c', 'mcp_servers.cde.command=...', ...]` (and `['exec', 'resume', sessionId, '--json', ...]` when resuming).
  - Parse Codex JSONL events (`thread.started` / `session_id`, `item.started` / `mcp_tool_call` → `activityForTool`, `agent_message` / `item.completed` → text, errors → plain English).
  - Isolated `cwd: workspaceDir`, `AbortController` kill on Stop, stale session clear + single retry.
- Add `electron/main/agent/codexProvider.test.ts`.
- Verify: `typecheck`, `lint`, `test`, `build`, `build:app`. Commit `P3b.2`.

### Task 3 (P3b.3): Google Antigravity Provider (`AntigravityProvider`)
- Create `electron/main/agent/antigravityProvider.ts`:
  - `findAgyExecutable()` checking `PATH`, `~/.local/bin/agy`, `/opt/homebrew/bin/agy`, `/usr/local/bin/agy`.
  - `buildAgyArgs()`: `['-p', '--output-format', 'stream-json', '--sandbox', '--disable-slash-commands', '--settings', settingsJson, ...]` (plus `--resume <sessionId>` when resuming), wiring `mcpServers.cde` in the ephemeral `--settings` JSON so user's global `agy` config is never mutated.
  - Parse `agy` NDJSON stream events (`conversation_id`/`session_id`, tool calls → `activityForTool`, assistant text/result, errors → plain English).
  - Isolated `cwd: workspaceDir`, `AbortController` kill on Stop, stale session clear + single retry.
- Add `electron/main/agent/antigravityProvider.test.ts`.
- Verify: `typecheck`, `lint`, `test`, `build`, `build:app`. Commit `P3b.3`.

### Task 4 (P3b.4): Multi-Provider UI, Docs & Branch Review
- Update `src/screens/workspace/SetupTab.tsx`: provider picker cards/selector (Claude Code, OpenAI Codex, Google Antigravity) with live status + **Check again**; show Claude's plan/API-key sub-options when Claude Code is active.
- Update `src/shell/AgentPanel.tsx`: compact provider selector in the header (using existing `src/ui` primitives & tokens) so creators can switch providers on the fly.
- Update `src/shell/StatusBar.tsx`: show active provider label (`Claude Code`, `Codex`, or `Antigravity`) + live status dot.
- Update `CLAUDE.md`, `docs/ROADMAP.md`, and `docs/HANDOVER.md`.
- Run full checks (`typecheck`, `lint`, `test`, `build`, `build:app`) + one fresh branch review over `phase3b-multi-provider`, fix any findings, commit `P3b.4`.
