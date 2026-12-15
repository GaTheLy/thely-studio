# Handover

For the next agent (or person) picking up CDE. Read this first, then `CLAUDE.md`. Written 15 December 2026.

## Where things stand

- **Phase 1 & Phase 2 are done** and merged to `main`.
- **Phase 3 is done** on branch `phase3-real-agent` (P3.1–P3.6): 17-tool Local HTTP API + real Mac date, `cde-mcp` stdio MCP server (`out/main/mcp.js`), multi-provider `AgentProvider` + `ClaudeProvider` (`@anthropic-ai/claude-agent-sdk`, per-thread SQLite sessions, strict MCP-only write guardrails, plan + API-key modes, `CDE_AGENT=mock` offline fallback), and installable Mac `.dmg` (`npm run dist:mac` → `release/CDE-0.1.0-arm64.dmg`). 182 tests; typecheck, lint, test, browser build, Electron build, and `.dmg` build all pass.
- **Next up: Phase 3b** — adding **GPT / Codex** (`CodexProvider`) and **Gemini / Antigravity** (`GeminiProvider`) behind Phase 3's `AgentProvider` interface + `cde-mcp`, plus a provider picker in Workspace › Setup.

## Your next step

1. Merge `phase3-real-agent` to `main` once the product owner approves.
2. Design Phase 3b (`docs/superpowers/specs/`), get approval, plan, and build one milestone at a time.

## Run it

```bash
npm install
npm run dev:app    # Mac app with hot reload (CDE_AGENT=mock for offline scripted agent)
npm run start:app  # Built Mac app
npm run dist:mac   # Installable Mac .dmg in release/
npm run dev        # Browser demo, at http://localhost:5173
npm run typecheck && npm run lint && npm test && npm run build && npm run build:app
```

- Mac screens: `/board`, `/ideas`, `/calendar`, `/pieces/:id`, `/workspace`. Phone screens: `/m` (Today), `/m/ideas`, `/m/board`, `/m/calendar`, `/m/agent`.
- **Demo data:** add `?reset=1` to any address to restore the seed. Workspace › Setup › Advanced has "Reset demo data" and "Start empty".
- **Today is fixed** at Saturday 12 December 2026 (`src/api/mock/clock.ts`), so seed dates line up.
- **Two windows stay in step** through localStorage's `storage` event: open a Mac page and `/m` side by side to test phone/Mac flows.
- `/kit` shows every UI component; `/debug` shows the raw db.

## Map of the repo

| Path | What's there |
|---|---|
| `src/domain` | Types and pure rules (planner, placement, calendar, slips, phone derivations). Unit tested. No React, no I/O. |
| `src/api/types.ts` | `CdeApi`, the only way the UI reads or changes data. Phase 2 puts IPC behind it. |
| `src/api/mock` | The mock backend: `store.ts` (writes, undo patches, receipts, localStorage), `tools*.ts` (the agent's named tools), `agent*.ts` (the scripted agent), `seed/`, `writes*.ts` (user writes). |
| `src/hooks` | TanStack Query hooks, query keys, the global save-error toast (`saveErrors.ts`). |
| `src/ui` | The component kit. Screens use only these and the tokens in `src/styles/tokens.css`. |
| `src/shell` | App frame: sidebar, status bar, agent panel (`AgentPanel` + `agent/ThreadView`), toasts. |
| `src/screens` | Mac screens, one folder each. |
| `src/mobile` | Phone screens (layout only; logic lives in `src/domain` and hooks). |
| `docs/PRODUCT.md` | Every screen and its checklist. |
| `docs/DOMAIN.md` | Data model, derived rules, agent tools, seed data, mock agent behaviour. |
| `docs/DESIGN.md` | Tokens, type, components, layout, patterns, copy. |
| `docs/ROADMAP.md` | Phases and milestones, with done-when checks. |
| `docs/superpowers/specs` | Approved designs, one per piece of work (one flow, phone app, Phase 2). Read them for the why. |
| `docs/superpowers/plans` | The implementation plans that built them. |

## How the product owner likes to work

- **One milestone at a time.** After each: run typecheck, lint, test and build; check it in the browser (Mac at 1440 × 900 and 1280 × 800, phone at 390 px wide, with the seed data and with Start empty); commit; summarise what changed; **wait for the go-ahead** before the next milestone.
- **Design before building.** For anything new, agree the design first (they like seeing options with a recommendation, and visual mockups for UI choices), write it to `docs/superpowers/specs/`, then a plan to `docs/superpowers/plans/`, then build.
- **Token-conscious.** They asked to save tokens: build tasks yourself rather than one subagent per task, and use one fresh reviewer for the whole branch at the end. Keep replies short.
- **Branches and merges.** Work on a branch; they choose when to merge to `main` (they've always chosen a local merge).
- **Explain unfamiliar tech in plain words.** They're a creator-product owner, not a backend engineer: when presenting a stack or a technical choice, say what each piece does, why it was picked, and the alternatives.
- **Your calls, out loud.** When you decide something on their behalf, list it in your summary with what it costs if wrong.

## Product principles that are easy to miss

The 14 product rules are in `CLAUDE.md`. Three more the product owner has stated:

- **The user keeps control.** CDE is agentic, but anything the agent makes or proposes must also be editable, addable and removable by hand, right where it's shown, including a proposal before it's approved. "Ask the agent again" is never the only way to change something.
- **One flow.** Every piece is made from an idea through Make it (by hand, or an agent proposal the user approves). There is no "New piece" and no separate "plans".
- **The phone is CDE on a smaller screen,** not a separate app: the same objects, words and rules. Mac-only things (footage, exports, building a shot list, Workspace) say so in one line where they would appear.

## Conventions that bit us before

- **Undo never loses the user's edits.** Agent receipts record `after` states; `store.undo` refuses when a row changed since (`src/api/mock/store.ts`). Keep that in Phase 2's SQLite store.
- **Failed saves.** Every failed mutation shows one toast through `MutationCache` (`src/hooks/queryClient.ts`), unless its hook sets `meta: { handlesError: true }` because the caller shows the error itself. Don't add per-call `toast(e.message)`.
- **Phone routes.** Shared Mac components reached from the phone use `useBase()` for links, and `Sheet` rises from the bottom on `/m` by itself. Check nothing on the phone links out of `/m`.
- **Touch targets.** `PhoneShell` sets `data-touch`; `src/ui` primitives grow to 44 px under the `touch:` variant. The Mac must look unchanged.
- **`?reset=1`** is stripped through the router (`src/main.tsx`), not only `history.replaceState`, or the + sheet writes it back.
- **Mock agent copy is asserted in tests.** When changing a reply, update the test in the same commit with an exact `toBe`.
- **Commit messages with quotes:** write the message to a file and use `git commit -F`.
- **Dev server** stops after a while in agent sessions; restart it when you need the browser.

## Known small items left (not blocking)

From M8b and M9 (see the "Left for later" line under M9 in `docs/ROADMAP.md`):

- Hand-built rows and fields that could become shared parts (`ListRow`, `PropertyList`, `AddRow`, `Fieldset`); off-grid half-step spacing classes; TagEditor duplicates TagInput.
- "Do this" button labels (OverloadChoice, SlipPanel); "Pay per use (API key)" label; a few status strings.
- Board card Alt+arrow moves aren't announced to screen readers; DropZone labels are noisy; Popover focus return.
- "Start writing" can add two lines on a double-click; a thread for a removed piece shows the generic hint; one-frame first-run flash.
- Topics show "New this morning 0" before their first check (needs a last-checked field).
- Phone: stage/date controls beside long titles on Board and Calendar rows; duplicated row styles (a `PhoneRow` part); back links always go to a fixed page; a toast can cover the + button.
- The Mac panel shows "idle" while the phone window's agent works (agent working state is per window; goes away when the main process owns the agent in P2.2).
