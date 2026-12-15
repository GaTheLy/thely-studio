# CDE, Content Development Environment

CDE is a desktop app for content creators. It runs the creator's own Claude Code (their own Claude plan) as an agent inside a workspace built for content: ideas and research, a board, a calendar, scripts, shot lists, editing prep, publishing kits and results. The agent changes the creator's data through named tools, and every change it makes is visible and can be undone.

It is niche-agnostic. A baker, a fitness coach and a tech reviewer should all feel at home.

## Status (15 Dec 2026)

Phase 1 (M0–M9, M8b), Phase 2 (P2.1–P2.6), and Phase 3 (P3.1–P3.6: real Claude Code agent via `AgentProvider` + `cde-mcp`, API-key mode, and installable Mac `.dmg`) are done on branch `phase3-real-agent`. Next up is **Phase 3b** (adding GPT / Codex and Gemini / Antigravity behind the same `AgentProvider` interface). Design: `docs/superpowers/specs/2026-12-15-phase3-real-agent-design.md`. Plan: `docs/superpowers/plans/2026-12-15-phase3-real-agent.md`.

## Current phase: Phase 3 complete — real Claude Code agent + Mac .dmg (ready for Phase 3b)

CDE runs as an installable Mac app (`npm run dist:mac` → `release/CDE-*.dmg`, or `npm run dev:app` / `npm run start:app` from the terminal) backed by SQLite + Drizzle, a single typed IPC bridge, a token-protected 17-tool Local HTTP API (`127.0.0.1`), `cde-mcp` (stdio MCP server), and `ClaudeProvider` (`@anthropic-ai/claude-agent-sdk` with per-thread SQLite sessions and strict MCP-only write guardrails). The browser demo (`npm run dev`) and `CDE_AGENT=mock` keep the scripted mock agent available for offline testing and demos.

Read `docs/ROADMAP.md` for the build order. Work one milestone at a time.

## Stack

- Electron + electron-vite + electron-builder (main process in `electron/main/`, preload in `electron/preload/`, stdio MCP server in `electron/mcp/`).
- SQLite via `better-sqlite3` + Drizzle (`electron/main/db/`).
- `@anthropic-ai/claude-agent-sdk` (`AgentProvider` pattern, ready for Phase 3b Codex & Gemini providers) + `@modelcontextprotocol/sdk` (`cde-mcp`).
- Vite, React, TypeScript (strict), React Router, TanStack Query, Tailwind CSS.
- Vitest for unit tests of `src/domain`, the mock backend, and main-process/MCP modules.
- Fonts: Geist and Geist Mono, self-hosted through Fontsource.
- Pin exact versions in `package.json`. Choose current stable releases, not betas.
- Add a dependency only when it clearly saves work. Ask before adding anything large.

## Commands

Keep these working at all times:
- `npm run dev`: start the browser demo
- `npm run dev:app`: start the Mac app in dev mode (with hot reload; set `CDE_AGENT=mock` for offline mock agent)
- `npm run build`: browser production build
- `npm run build:app`: Electron Mac app build (includes `out/main/mcp.mjs`)
- `npm run start:app`: run the built Mac app
- `npm run dist:mac`: build installable Mac `.dmg` in `release/`
- `npm run typecheck`: `tsc --noEmit && tsc -p tsconfig.node.json --noEmit`
- `npm test`: Vitest
- `npm run lint`: ESLint

## Architecture

```
electron/
  main/        Mac app main process: BrowserWindows, CdeService, SQLite + Drizzle (`db/`), IPC (`ipc.ts`), 17-tool Local HTTP API (`httpApi.ts`, `httpTools.ts`), real Mac files & watcher (`files.ts`, `fsHelpers.ts`), and multi-provider agent (`agent/`)
  mcp/         Standalone stdio MCP server (`cde-mcp`, built to `out/main/mcp.js`) exposing all 17 CDE tools over the Local HTTP API
  preload/     Sandboxed preload bridge exposing `window.cde` (`call`, `on`, `today`, `pathForFile`)
src/
  domain/      types and pure rules: planner, capacity, calendar derivation, validation. No React, no I/O. Unit tested.
  api/
    types.ts   the CdeApi interface. The only way the UI reads or changes data.
    bridge.ts  compile-time-checked IPC method allowlist and `CdeBridge` types
    ipc.ts     Electron renderer client forwarding `CdeApi` over `cde:call` / `cde:event`
    mock/      shared domain store/tools/scripted agent; also runs in-browser for `npm run dev`
    index.ts   picks IPC in Electron (`window.cde`) or mock in the browser
  hooks/       TanStack Query hooks wrapping CdeApi, one place for query keys and invalidation
  ui/          the component kit. Every screen is built from these.
  shell/       app frame: sidebar, status bar, agent panel
  screens/     one folder per screen
  mobile/      phone screens, served at /m/* (second window in Electron via Window > Open Phone Window)
```

Rules:
- Screens never import from `api/mock`. They use hooks, and hooks use `CdeApi`.
- Phone screens hold layout only. Rules and data go through `src/domain` and hooks, so the phase 4 native app only redraws them.
- Business rules (capacity, days off, what goes on the calendar, the rule that a teaser can't go out before what it links to) live in `src/domain` as pure functions with tests. The mock backend and the UI both call them. They must not be duplicated inside components.
- Every write through `CdeApi` that the agent makes produces an `AgentChange` record with an undo patch. User writes don't create receipts.
- The mock db persists to localStorage and has a "Reset demo data" action (in Workspace > Setup > Advanced, and on `?reset=1`).
- Mock calls wait 150 to 400 ms, so loading states are real.
- "Today" in the mock is fixed at Saturday 12 December 2026 (`MOCK_TODAY` in `api/mock/clock.ts`), so seed data always lines up. Domain code takes "today" as an argument and never reads the system clock.

The full data model, tool list and seed data are in `docs/DOMAIN.md`.

## Design system: follow it exactly

The mockups drifted because each screen was styled by hand. The fix is that nobody styles by hand: tokens live in one place and screens are built only from `src/ui`.

- Use only the tokens defined in `src/styles/tokens.css` (one Tailwind v4 `@theme` block; there is no `tailwind.config`), listed in `docs/DESIGN.md`. Tailwind's default palette, radii, shadows and type scale are cleared, so only tokens exist. No raw hex values, no arbitrary Tailwind values like `p-[13px]`. `npm run lint` fails on both anywhere in `src`.
- Build screens only from `src/ui` components. If a screen needs something new, add it to `src/ui` first and document it in `docs/DESIGN.md`.
- The accent (vermilion, `accent`) means one thing: the agent changed or suggested this. It is never used for buttons, links, focus rings or decoration.
- Format colours (video blue, article green, photo amber) mark a format's identity, as a dot, a tinted calendar item or a chip. They are never used for chrome.
- Primary buttons are near-black. One primary action per area.
- Sentence case everywhere. No emoji. No gradients. No coloured left-border cards. No glassmorphism.
- 4 px spacing grid. Geist for text; Geist Mono for times, dates, counts and tool names.
- Light theme only in phase 1, but every colour goes through a token so dark mode can be added later.

## Product rules: never break these

These came out of two rounds of review with a working creator. Each one fixed a real problem.

1. Everything the agent writes, the user can edit by hand: scripts, timestamps, shot lists, captions, research, dates. Anything the agent adds or proposes can be changed, added to or removed by hand where it's shown, including a proposal before it's approved. Asking the agent again is never the only way to change something.
2. The agent suggests, it never overwrites. If the user has edited a block, the agent can only attach a suggestion to it, which the user accepts or dismisses.
3. Every agent change shows a receipt (tool name plus a short summary) with Undo, in the agent panel and next to the thing it changed (the accent caret).
4. Nothing reaches the board without the user approving it. Every piece is made from an idea through Make it, by the user or through an agent proposal the user approves (one idea or a whole week).
5. One piece has many outputs (posts). A video can go to YouTube, with a vertical cut posted to TikTok, Reels and Shorts, plus a LinkedIn teaser. Board cards show the piece. The calendar shows every output.
6. The planner respects the creator's weekly hours, days off and how long each format takes them. It says so when a request would overload the week, and offers choices, including "make it anyway".
7. The calendar is derived from the same data as the publish kit and the piece's work days. Posts, shoot days, edit days, B-roll and export deadlines all appear. Nothing is entered twice.
8. CDE does not post for the creator. A scheduled time means a reminder on their phone, with the caption ready to copy. A post counts as out only after they tap "I posted it".
9. An output that links to another output can't be scheduled before the one it links to goes live. The agent catches this and offers to reword it or move it.
10. The agent shows only reasons it can back up with data CDE actually has: the creator's research topics, public counts on a source, numbers they typed into Results. It never claims to have read comments or analytics it doesn't have.
11. Anything learned from history (times per format, brand voice, what's working) starts as a labelled guess for new creators: "Starting guess, adjusts after your first 3 pieces".
12. Script style is per piece and switchable at any time without losing text: Doc, Two columns, or Timed. The shot list is optional.
13. When a piece slips (a task past its date that endangers a deadline), the agent raises it and offers options. It changes nothing until the user picks.
14. Developer details (terminal, MCP, tool counts) are hidden behind Workspace > Setup > Advanced. Copy is written for creators.

## Conventions

- TypeScript strict. No `any`. No non-null assertions to silence errors.
- Components stay small. If a file passes about 250 lines, split it.
- Dates are ISO strings (`2026-12-18`, `2026-12-18T19:00`), local time, no time zones in phase 1.
- IDs are short readable strings in seed data (`piece-morning-routine`), random elsewhere.
- Accessibility: real `<button>`, `<a>` and labelled inputs, visible focus, keyboard support for tabs, menus and the board.
- Copy: plain English, short sentences, no hype, no exclamation marks. Say what happened and what the user can do.

## Definition of done for a screen

- `typecheck`, `lint` and `test` pass.
- Built only from `src/ui` and tokens.
- Works with the seed data and with an empty state (Workspace > Setup > Advanced > "Start empty").
- Every agent change on it shows a receipt and can be undone.
- Meets its checklist in `docs/PRODUCT.md`.
- You opened it in the browser and checked it at 1440 × 900 and at 1280 × 800 (a phone screen at 390 px wide).

## Reference

- `docs/PRODUCT.md`: screens, flows and the checklist for each
- `docs/DOMAIN.md`: data model, derived rules, agent tools, seed data, mock agent behaviour
- `docs/DESIGN.md`: tokens, type, components, patterns, copy
- `docs/ROADMAP.md`: milestones for phase 1, and what comes after
- `docs/HANDOVER.md`: where things stand, how the product owner likes to work, conventions that bit us, small items left
- `docs/superpowers/specs/`: approved designs and their reasons; `docs/superpowers/plans/`: the plans that built them

If the mockups and these docs disagree, the docs win.
