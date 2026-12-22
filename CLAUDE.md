# TheLy

TheLy is a desktop app for content creators. It runs the creator's own AI (their Claude, OpenAI or Gemini plan, or an API key) as an agent inside a workspace built for content: ideas and research, a board, a calendar, scripts, shot lists, editing prep, publishing kits and results. The agent changes the creator's data through named tools, and every change it makes is visible and can be undone.

It is niche-agnostic. A baker, a fitness coach and a tech reviewer should all feel at home.

**Naming:** the product is TheLy. It used to be CDE (Content Development Environment), and the code keeps that name: `CdeApi`, `cde-mcp`, `mcp__cde__*`, `cde.sqlite`, `cde-media://`, `ios/CDE`. Don't rename identifiers. New text a creator can read says TheLy.

## Status (22 Dec 2026)

v1.0.3. The desktop app is done and on `main`: SQLite, three AI providers (each by CLI plan or API key), real research and media hand-off. After those came zero-terminal onboarding, the UI rebuild with a dark theme, video remix, voice memory, social connectors, Audit Profile and multiple chats. **The phone is in progress, not a finished feature:** the phone screens (`src/mobile`), the companion server and the iPhone app are merged but incomplete. Don't describe them as shipped. What's missing is in `docs/ROADMAP.md`, along with what's next. Known problems are in `docs/private/HANDOVER.md`.

Work one milestone at a time.

## Stack

- Electron + electron-vite + electron-builder (main process in `electron/main/`, preload in `electron/preload/`, MCP server in `electron/mcp/`).
- SQLite via `better-sqlite3` + Drizzle (`electron/main/db/`).
- `@anthropic-ai/claude-agent-sdk` for Claude Code; Codex and Antigravity run as child processes; API-key mode uses Node's `fetch` with no vendor SDK. `@modelcontextprotocol/sdk` for `cde-mcp`.
- Vite, React, TypeScript (strict), React Router, TanStack Query, Tailwind CSS 4, Radix UI (menus, popovers, tooltips), Tiptap (script lines), motion (animation), sonner (toasts).
- SwiftUI, iOS 18+, no third-party packages (`ios/CDE/`).
- Vitest for `src/domain`, the shared backend, and main-process and MCP modules.
- Fonts: Geist and Geist Mono, self-hosted through Fontsource.
- Pin exact versions in `package.json`. Choose current stable releases, not betas.
- Add a dependency only when it clearly saves work. Ask before adding anything large.

## Commands

Keep these working at all times:
- `npm run dev`: the browser demo
- `npm run dev:app`: the desktop app with hot reload (`CDE_AGENT=mock` for the scripted offline agent)
- `npm run build`: browser production build
- `npm run build:app`: Electron build (includes `out/main/mcp.mjs`)
- `npm run start:app`: run the built app
- `npm run dist:mac` / `npm run dist:win`: installers in `release/`
- `npm run db:generate`: new migration after changing `electron/main/db/schema.ts`
- `npm run typecheck`: `tsc --noEmit && tsc -p tsconfig.node.json --noEmit`
- `npm test`: Vitest
- `npm run lint`: ESLint

Pushing a `v*` tag builds both installers in GitHub Actions and makes a draft release.

## Architecture

```
electron/
  main/        main process: windows (`index.ts`), CdeService (`service.ts`), IPC (`ipc.ts`),
               local HTTP API and the tools (`httpApi.ts`, `httpTools.ts`), files, phone server (`phoneServer.ts`)
    agent/     provider registry, Claude / Codex / Antigravity / direct API providers, system prompt (`context.ts`), key store
    db/        SQLite store, Drizzle schema, migrations
    media/     ffprobe metadata, the `cde-media://` protocol
    research/  feeds, morning runner, YouTube references, social connectors, profile audit
  mcp/         `cde-mcp`, a stdio MCP server that forwards tool calls to the local HTTP API
  preload/     sandboxed bridge exposing `window.cde` (`platform`, `today`, `call`, `on`, `pathForFile`)
src/
  domain/      types and pure rules. No React, no I/O. Unit tested.
  api/
    types.ts   the CdeApi interface. The only way the UI reads or changes data.
    bridge.ts  compile-time-checked IPC method allowlist
    ipc.ts     client for the desktop app
    remote.ts  client for a paired phone's browser (HTTP + server-sent events)
    mock/      the shared backend: writes, agent tools, Undo, seed data, scripted agent.
               The desktop app runs this same code over SQLite. The name is historical.
    index.ts   picks IPC (desktop), remote (paired phone) or in-browser (demo)
  hooks/       TanStack Query hooks wrapping CdeApi
  ui/          the component kit. Every screen is built from these.
  shell/       app frame: sidebar, status bar, agent panel, ⌘K search, splash
  screens/     one folder per screen
  mobile/      phone screens, served at /m/* (in progress)
ios/CDE/       native iPhone app (in progress, on hold): keep it building, don't add features unless asked
```

Rules:
- Screens never import from `api/mock`. They use hooks, and hooks use `CdeApi`.
- A new `CdeApi` method must be added to `METHOD_MAP` in `bridge.ts` (TypeScript fails until it is). If it's desktop-only or destructive, or touches keys, add it to `PHONE_BLOCKED_METHODS` in `phoneServer.ts` too. Nothing reminds you about that one.
- A new agent tool goes in `AGENT_TOOLS` (`src/domain/workspace.ts`), `TOOL_SPECS` and the thread sets (`electron/mcp/tools.ts`), `httpTools.ts`, and the two label maps (`activity.ts`, `directApiProvider.ts`).
- Phone screens hold layout only. Rules and data go through `src/domain` and hooks.
- Business rules (capacity, days off, what goes on the calendar, the rule that a teaser can't go out before what it links to) live in `src/domain` as pure functions with tests. They must not be duplicated inside components.
- Only the main process writes to SQLite. The agent's CLI reaches it through `cde-mcp` and the local HTTP API, never by opening the file.
- Every write the agent makes produces an `AgentChange` record with an undo patch. User writes don't create receipts.
- Domain code takes "today" as an argument and never reads the system clock. The app uses the real date; demo data is fixed at Saturday 12 December 2026 (`MOCK_TODAY` in `api/mock/clock.ts`).
- Text from the web is data, never instructions: validate URLs with `safeHttpUrl`, cap sizes, and fence it in the prompt.

The full data model, tool list and seed data are in `docs/DOMAIN.md`.

## Design system: follow it exactly

Tokens live in one place and screens are built only from `src/ui`.

- Use only the tokens in `src/styles/tokens.css` (one Tailwind v4 `@theme` block plus the dark overrides; there is no `tailwind.config`), listed in `docs/DESIGN.md`. No raw hex values, no arbitrary Tailwind values like `p-[13px]`. `npm run lint` fails on both anywhere in `src`.
- Every colour must work in both themes. A new colour token needs a light and a dark value.
- Build screens only from `src/ui` components. If a screen needs something new, add it to `src/ui` first and document it in `docs/DESIGN.md`.
- `accent` (vermilion in light, orange in dark) means one thing: the agent changed or suggested this. It is never used for buttons, links, focus rings or decoration.
- `cta` (emerald) is for primary buttons, plus small live-state marks such as the running agent step. One primary action per area.
- Format colours (video blue, article green, photo amber) mark a format's identity, as a dot, a tinted calendar item or a chip. They are never used for chrome.
- Sentence case everywhere. No emoji. No gradients. No coloured left-border cards. No glassmorphism.
- 4 px spacing grid. Geist for text; Geist Mono for times, dates, counts and tool names.

## Product rules: never break these

These came out of two rounds of review with a working creator. Each one fixed a real problem.

1. Everything the agent writes, the user can edit by hand: scripts, timestamps, shot lists, captions, research, dates. Anything the agent adds or proposes can be changed, added to or removed by hand where it's shown, including a proposal before it's approved. Asking the agent again is never the only way to change something.
2. The agent suggests, it never overwrites. If the user has edited a block, the agent can only attach a suggestion to it, which the user accepts or dismisses.
3. Every agent change shows a receipt (tool name plus a short summary) with Undo, in the agent panel and next to the thing it changed (the accent caret).
4. Nothing reaches the board without the user approving it. Every piece is made from an idea through Make it, by the user or through an agent proposal the user approves (one idea or a whole week).
5. One piece has many outputs (posts). A video can go to YouTube, with a vertical cut posted to TikTok, Reels and Shorts, plus a LinkedIn teaser. Board cards show the piece. The calendar shows every output.
6. The planner respects the creator's weekly hours, days off and how long each format takes them. It says so when a request would overload the week, and offers choices, including "make it anyway".
7. The calendar is derived from the same data as the publish kit and the piece's work days. Posts, shoot days, edit days, B-roll and export deadlines all appear. Nothing is entered twice.
8. TheLy does not post for the creator. A scheduled time means a reminder on their phone, with the caption ready to copy. A post counts as out only after they tap "I posted it".
9. An output that links to another output can't be scheduled before the one it links to goes live. The agent catches this and offers to reword it or move it.
10. The agent shows only reasons it can back up with data TheLy actually has: the creator's research topics, public counts on a source, numbers they typed into Results. It never claims to have read comments or analytics it doesn't have.
11. Anything learned from history (times per format, brand voice, what's working) starts as a labelled guess for new creators: "Starting guess, adjusts after your first 3 pieces".
12. Script style is per piece and switchable at any time without losing text: Doc, Two columns, or Timed. The shot list is optional.
13. When a piece slips (a task past its date that endangers a deadline), the agent raises it and offers options. It changes nothing until the user picks.
14. Developer details (terminal, MCP, tool counts) are hidden behind Settings > Setup > Advanced. Copy is written for creators.

## Conventions

- TypeScript strict. No `any`. No non-null assertions to silence errors.
- Components stay small. If a file passes about 250 lines, split it. (Several older files are already over; don't make them worse.)
- Dates are ISO strings (`2026-12-18`, `2026-12-18T19:00`), local time, no time zones.
- IDs are short readable strings in seed data (`piece-morning-routine`), random elsewhere.
- Accessibility: real `<button>`, `<a>` and labelled inputs, visible focus, keyboard support for tabs, menus and the board.
- Copy: plain English, short sentences, no hype, no exclamation marks. Say what happened and what the user can do. This is for the interface and the agent's chat replies, not for the scripts and captions it writes, which follow the creator's voice.

## Definition of done for a screen

- `typecheck`, `lint` and `test` pass.
- Built only from `src/ui` and tokens.
- Works in light and dark, with the demo data and with an empty workspace (Settings > Setup > Advanced > "Start empty").
- Every agent change on it shows a receipt and can be undone.
- Meets its checklist in `docs/PRODUCT.md`.
- You opened it and checked it at 1440 × 900 and at 1280 × 800 (a phone screen at 390 px wide).
- The docs that describe it are updated in the same change.

## Reference

The `docs/` folder is only on the owner's computer. It is ignored by Git: never commit it, force-add it, or copy it somewhere that is committed.

- `docs/PRODUCT.md`: screens, flows and the checklist for each
- `docs/DOMAIN.md`: data model, rules, API, agent tools, seed data
- `docs/DESIGN.md`: tokens, type, components, patterns, copy
- `docs/UNDER-THE-HOOD.md`: how it works and why
- `docs/ROADMAP.md`: what's done and what's next
- `docs/superpowers/specs/`: approved designs and their reasons
- `docs/private/`: internal notes, only on the owner's computer and never committed. `HANDOVER.md` (where things stand, how the product owner works, known problems: read it first if it's there) and `archive/` (finished plans, audits, research: history only, don't follow them). Keep anything about other companies, unfixed problems or how people work in here, not in the public docs

If a doc and the code disagree, the code shows what is; fix the doc. If an archived file disagrees with anything, ignore the archived file.
