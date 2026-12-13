# CDE roadmap

## Phase 1: frontend with a mock backend (now)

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
- Finds with reasons, chat, Research progress, then a brief, then the plan tray, capacity, edit rows, the overload choice, approve, then queued, with Undo.
- Done when: the six-step flow works with the scripted agent, and approving creates the 4 pieces, 7 posts and the shoot and edit blocks on the calendar, with nothing on 25 or 31 Dec.

### M4b. Ideas workspace
- Strategy (pillars, guardrails, patterns) in Workspace > Strategy.
- Idea bank with lists, filters and the Inbox and Plans tabs; idea pages with a brief by format and their own agent thread (research, hooks, main content, caption); the plan page with calendar table, briefs and prep checklist.
- Done when: asking for ideas creates a list; one idea goes from New to a full brief through its thread; a plan built from ideas approves into pieces whose scripts start from their briefs, with prep tasks on the calendar, and Undo removes it all.

### M5. Piece: script and shot list
- Piece header and tabs (by format). Script in Doc, Two columns and Timed styles; editable blocks, sections, estimated and pinned times, tracked changes and review, suggestions on user-edited blocks, comments sent to the agent, hook options, versions.
- Shot list: editable table, framing select, groups, reorder, takes, suggestions from script changes, "Make a shot list" from doc notes, the pin-comment task created from a script line.
- Done when: switching style back and forth loses nothing, and an agent rewrite never changes a block the user typed in.

### M6. Edit, publish kit, results
- Edit tab: B-roll from shots, checklist, the hand-off (B-roll list as CSV or print), export slots, footage, and the slip banner with options.
- Publish kit for video and for articles, the teaser link-order fix, after-posting tasks, "Set N reminders".
- Results entry and insights with their basis.
- Done when: the morning routine piece goes from Editing to Published using only the UI, and its posts move from reminder-set to posted.

### M7. Workspace and first run
- All six Workspace tabs, Advanced (terminal toggle, tool count, reset, start empty).
- First run on an empty db, with starting guesses labelled.
- Done when: "Start empty" puts you on first run, and choices there change the template defaults.

### M8. Phone routes
- `/m/capture`, `/m/share`, `/m/shoot` (today's shoot), `/m/shoot/:pieceId`, `/m/today` at 390 px, using the same mock db.
- Done when: keeping a take on the phone route shows "take N of M" on the desktop shot list and in the Edit tab.

### M9. Polish pass
- Consistency audit across every screen against `docs/DESIGN.md`, empty and loading states, keyboard pass, copy pass.

## Phase 2: desktop app and real data

- Electron (main process with Node, the React app as the renderer). Move the mock API behind IPC first, then replace the store with SQLite (Drizzle), with the main process as the only writer.
- A local HTTP API that the agent's MCP server will call.
- The file system: footage folders, export files, drag and drop.

## Phase 3: the agent for real

- Run the user's own Claude Code CLI unmodified, through node-pty, in the project folder. The user signs in with Claude Code's own login; CDE never handles their credentials. Also offer an API-key mode through the Agent SDK.
- `cde-mcp`: a stdio MCP server exposing the same tools as the mock (names in `docs/DOMAIN.md`), calling the local API.
- Claude Code hooks (Stop, Notification) feed the agent's state and receipts to the UI.
- Swap the mock agent for the real one behind the same `CdeApi`.

## Phase 4: research, media, phone

- Research: scheduled source checks (feeds, no AI), plus on-demand research using the agent's web tools. Store only a summary and the link. Pages are treated as data, never as instructions.
- Media: editor timelines from the kept takes in script order (CapCut, Premiere, Final Cut, Resolve), whisper.cpp transcripts, ffmpeg for cuts and previews, timeline export (OTIO, FCPXML, Premiere XML), a CapCut-friendly folder export, sharp for photo crops.
- Phone companion: capture, share sheet, shoot list with takes, post reminders. It syncs through an encrypted relay, and drafts and footage stay on the Mac.

## Phase 5: accounts and posting

- Read analytics from connected accounts, so reasons can use real comment and view data.
- Optional direct posting where the platform's API allows it. Reminders remain the default.
