# Phase 2: CDE becomes a Mac app

Date: 15 December 2026. Status: **approved by the product owner**, not started. Next step: write the implementation plan (`docs/superpowers/plans/`), then build P2.1.

Decisions already made:
- The plan below, including its four new dependencies: Electron, electron-vite, better-sqlite3 and Drizzle (CLAUDE.md asks before adding large dependencies; this approval covers them).
- **Terminal only in Phase 2.** The app starts with a command; no `.dmg`, signing or notarisation. Packaging is the last milestone of Phase 3.

## Why

Phase 1 built every screen against a fake backend in the browser. Phase 2 moves that backend into a Mac app. One process owns the data, saves it in a real database on the Mac, reads and writes real folders, and opens a small local API that the real agent uses in Phase 3. The screens barely change, because they only ever talk to the backend through one contract, `CdeApi` (`src/api/types.ts`).

Estimated effort: about a third of Phase 1.

## Goals

- A native Mac window running today's screens, started from the terminal.
- All data in SQLite on the Mac. The main process is the only writer.
- The Phase 1 store, tools and scripted agent run in the main process unchanged: same rules, receipts, Undo and tests.
- A local HTTP API (this Mac only, token-protected) that runs the same named tools, ready for `cde-mcp` in Phase 3.
- Real files: the Mac folder picker, footage and photo folders read from disk, exports written to disk, files dropped onto a piece.
- The in-browser demo (`npm run dev`) keeps working against the in-browser mock, for quick checks and demos.

## Non-goals

- The real agent (Claude Code, node-pty, cde-mcp). That's Phase 3.
- Packaging, signing, auto-update. End of Phase 3.
- A real phone app or relay. Phase 4. The `/m` screens open in a second app window for now.
- Moving data out of the browser demo's localStorage. The app starts empty, with demo data one click away.

## Words used here

| Term | Meaning |
|---|---|
| Electron | A desktop-app framework bundling Chromium (draws the screens) and Node.js (files, programs, database) into one Mac app. |
| Main process / renderer | Electron's two halves. The renderer is the window running CDE's React screens. The main process runs in the background and owns data, files and the database. A window can't touch the disk; it asks the main process. |
| IPC, preload bridge | IPC is message passing between the window and the main process. The preload bridge is a tiny script that exposes exactly two functions to the window: call the backend, and listen for changes. |
| electron-vite | Vite (already our build tool) configured to build the main process, the preload bridge and the renderer together, with hot reload. |
| SQLite, better-sqlite3 | A database in one file on the Mac, no server. better-sqlite3 is the synchronous Node driver for it. |
| Drizzle, drizzle-kit, migrations | Typed table definitions in TypeScript; drizzle-kit generates numbered migrations that update saved data when its shape changes. |
| Native module | Compiled C/C++ code (better-sqlite3). It must be rebuilt for the exact Electron version. |
| Local HTTP API | A server on 127.0.0.1 only, with a secret token, that other programs on this Mac (cde-mcp in Phase 3) call to run CDE's tools. |

## Architecture

```mermaid
flowchart LR
  subgraph W["Windows (renderer, React)"]
    MAC["Mac screens"]
    PH["Phone screens /m (second window)"]
    HK["hooks + TanStack Query"]
    MAC --> HK
    PH --> HK
  end
  BR["preload bridge: window.cde.call / window.cde.on"]
  HK -- "CdeApi call" --> BR
  BR -- "IPC invoke" --> SVC
  subgraph M["Main process (Node, the only writer)"]
    SVC["CdeService: store, tools, scripted agent, receipts + Undo (Phase 1 code)"]
    DB[("SQLite: better-sqlite3 + Drizzle")]
    FS["Files: footage folders, exports"]
    HTTP["Local API: 127.0.0.1 + token"]
    SVC --> DB
    SVC --> FS
    HTTP --> SVC
  end
  SVC -- "changed event" --> BR
  MCP["cde-mcp + Claude Code (Phase 3)"] -. "HTTP" .-> HTTP
```

One change, end to end (a caption edited on the Mac while the phone window is open):

```mermaid
sequenceDiagram
  participant UI as Mac window
  participant B as Preload bridge
  participant S as CdeService (main)
  participant D as SQLite
  participant P as Phone window
  UI->>B: api.updateOutput(id, {caption})
  B->>S: ipc invoke "cde:call"
  S->>S: store.write(tx), rules from src/domain
  S->>D: one transaction (rows + receipt if agent)
  S-->>B: result
  S-->>UI: "changed" event
  S-->>P: "changed" event
  UI->>UI: TanStack Query refetches
  P->>P: refetches
```

## Stack, reasons and alternatives

| Choice | Why | Alternatives considered |
|---|---|---|
| Electron | Backend is TypeScript; Phase 3 runs the user's Claude Code CLI through node-pty, which needs Node. Orca and T3 Code ship on Electron for the same reason. | Tauri (Rust backend, Safari engine, no node-pty: a backend rewrite). A web app (can't read folders or run Claude Code). |
| electron-vite | One config for main, preload and renderer, hot reload; we already use Vite 8; Orca uses it. | Electron Forge + Vite plugin (more setup). vite-plugin-electron (less maintained). |
| SQLite via better-sqlite3 | One file, no server; synchronous, which matches the store's one-write-at-a-time transactions and Undo; fast and widely used. | `node:sqlite` (younger, less tooling). sql.js/WASM (whole DB in memory, written out in one piece). libSQL (aimed at cloud sync). |
| Drizzle + drizzle-kit | Typed tables, versioned migrations; named in the roadmap. | Raw SQL (untyped, hand migrations). Prisma (separate engine, awkward in Electron). Kysely (no migration story of its own). |
| Rows that keep their shape | One table per record kind (the keys of `Tables` in `src/domain/types.ts`), with `id` and the fields we filter on as columns and the rest as a JSON column. The store, receipts and Undo patches (row-shaped) stay as tested. | Every field a column (rewrites the store and Undo). One JSON blob (no safe partial writes, no queries). |
| One typed IPC channel | `cde:call(method, args)` answered from `CdeApi`, plus `cde:event` for changes. About 50 lines; the contract already exists. | tRPC over IPC (a second way to describe the same API). A channel per method (dozens of hand-kept names). |
| Local HTTP API on Node `http` | 127.0.0.1, random port, token in a user-only file; runs the same named tools as the mock agent (names in `docs/DOMAIN.md`). | Express/Fastify (unneeded for a few routes). MCP server inside the app (Claude Code expects to start MCP servers itself). |
| Security defaults | `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; the bridge exposes only its two functions; the API never listens beyond this Mac. | Node in the renderer (the usual way Electron apps get exploited). |
| Tests | The Phase 1 store and agent tests also run against an in-memory SQLite DB; small tests for the bridge and the local API. | Playwright-for-Electron end-to-end tests: later. |

## Milestones (done-when for each)

1. **P2.1 The Mac window.** Electron + electron-vite: a native window loading today's screens, in development and as a built app, started from the terminal. `npm run dev` still runs the browser demo.
   Done when the board opens in the app window and every Phase 1 check still passes in the browser.
2. **P2.2 The backend moves into the app.** Store, tools and scripted agent run in the main process; the window reaches them through the bridge; every window hears about changes. Still saved as one JSON file at this step.
   Done when the Phase 1 flows work in the app, and an edit in the phone window shows in the Mac window.
3. **P2.3 Real storage.** SQLite tables and migrations with Drizzle. Each store write is one database transaction, receipts and Undo included. Reset demo data and Start empty work on the database.
   Done when quitting and reopening keeps everything, Undo still refuses to lose the user's edits, and the store tests pass on SQLite.
4. **P2.4 The local door for the agent.** Local HTTP API, this Mac only, behind a token, running the same named tools and recording the same receipts. Shown in Workspace › Setup › Advanced.
   Done when a test client moves a post through the API and the receipt with Undo appears in the agent panel.
5. **P2.5 Real files.** The Mac folder picker; footage and photo folders read from disk (changes picked up while open); exports written to disk; files dropped onto a piece. Folders remembered across restarts (macOS security-scoped bookmarks where needed).
   Done when choosing a real folder lists its clips, Match by name links them to shots, and an export lands on disk.
6. **P2.6 Docs and the Phase 2 check.** CLAUDE.md's phase rules, DOMAIN, PRODUCT, ROADMAP updated; full check in the app and in the browser demo.
   Done when typecheck, lint, tests and both builds pass, and the full walk works in the app.

## Stays the same

Every screen, the UI kit, the hooks and `src/domain`; the scripted agent (the real one is Phase 3, behind the same `CdeApi`); receipts and Undo for every agent change, and Undo never losing the user's edits; the browser demo.

## Risks

- **Native module builds.** better-sqlite3 must be built for Electron's Node ABI (electron-vite + a rebuild step; pinned versions).
- **Two writers.** Only the main process writes; windows never touch the database. This retires Phase 1's localStorage `storage`-event sync between tabs (`src/api/mock/store.ts` `reload`), which stays only for the browser demo.
- **First real data.** The app starts empty; demo data is in Setup › Advanced. No migration from the browser demo.
- **Mac permissions.** Picked folders are remembered with bookmarks so CDE can reopen them after a restart without asking again.

## Left to the builder

- Exact Electron and electron-vite versions (current stable, pinned; check with `npm view <pkg> version`).
- Where the main-process code lives (suggested: `electron/main/`, `electron/preload/`, keeping `src/` as the renderer), and how `src/api/index.ts` picks the IPC client in the app and the mock in the browser.
- The JSON-column schema per table, and which fields become real columns.
- How the local API's port and token file are found by Phase 3's cde-mcp (suggested: a JSON file in the app's user-data folder).
