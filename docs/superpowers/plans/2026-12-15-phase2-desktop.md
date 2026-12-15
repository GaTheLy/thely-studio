# Phase 2: Desktop App and Real Data — Implementation Plan

**Goal:** Turn CDE from a browser-only mock into a real Mac desktop app (started from the terminal) with local SQLite storage, a single typed IPC bridge, a token-protected local HTTP API for Phase 3's agent, and real Mac folders/exports—while keeping the browser demo (`npm run dev`), every Phase 1 screen, receipts, Undo safety, and all 155 existing tests working.

**Spec:** [2026-12-15-phase2-desktop-design.md](../specs/2026-12-15-phase2-desktop-design.md)
**Roadmap:** [docs/ROADMAP.md](../../ROADMAP.md) (Milestones P2.1–P2.6)

**Branch:** `phase2-desktop` (one commit per milestone; product owner decides when to merge to `main`).

## Approved Stack & Pinned Versions

Checked via `npm view <pkg> version` on 15 Dec 2026 (pinned exact versions in `package.json` per `CLAUDE.md`):

| Package | Version | Role |
|---|---|---|
| `electron` | `45.7.0` | Runs the native Mac window (Chromium) and background backend (Node.js) in one app. |
| `electron-vite` | `6.0.0` | Builds main process, preload bridge, and renderer together with hot reload (uses our existing Vite 8). |
| `better-sqlite3` | `13.2.0` | Fast, synchronous SQLite database driver for Node.js (one file on disk, no server). |
| `@types/better-sqlite3` | `9.6.0` | TypeScript types for `better-sqlite3`. |
| `drizzle-orm` | `0.45.4` | Typed SQLite table definitions and queries in TypeScript. |
| `drizzle-kit` | `0.31.11` | Generates versioned SQL migration files when table shapes change. |

*(If `electron-vite@6.0.0` or `better-sqlite3@13.2.0` has a peer-dependency or Electron-ABI mismatch with `electron@45.7.0`, we will verify during install and report any adjusted pin before proceeding.)*

## Global Constraints

- **One milestone at a time:** After each milestone, run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (and `npm run build:electron` once added), verify in both the Mac app window and the browser demo, commit with `git commit -F`, write a short summary with any decisions made and their cost if wrong, and wait for go-ahead.
- **Keep Phase 1 intact:** `npm run dev` still runs the browser demo against the in-browser mock. All 155 Phase 1 tests stay green.
- **Security defaults:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. The preload bridge exposes only `window.cde.call`, `window.cde.on`, `window.cde.today`, and `window.cde.pathForFile` (in P2.5). Local HTTP API binds strictly to `127.0.0.1`.
- **Single writer:** Only Electron's main process writes to storage/SQLite. Windows never touch the database directly; they receive `DbEvent` broadcasts over IPC.
- **Undo safety:** Every agent change records `before` and `after` row states. Undo refuses if a later change touched the same rows, a row was removed, an idea already spawned a piece, or the user edited the row since.
- **Design system & product rules:** Any small UI additions (e.g., Local API status in Workspace › Setup › Advanced) use only `src/ui` components and `src/styles/tokens.css`. Product rules 1–14 stay intact.
- **Branch review:** One fresh reviewer checks the whole branch after P2.6 before merge.

## Key Builder Calls (Surfaced Up Front)

1. **Folder structure (`electron/` separate from `src/`):** Main process code lives in `electron/main/` and preload in `electron/preload/`. `src/` stays the pure renderer + shared domain/api code.
   - *Why:* Keeps `npm run dev` (browser demo) and Vite config clean with zero Node/Electron imports leaking into browser bundles.
   - *Cost if wrong:* Low—moving files later is mechanical.
2. **Routing in the built Electron app (`HashRouter` when `window.cde` exists, `BrowserRouter` in browser):**
   - *Why:* Built Electron apps load `file://.../index.html`, where `BrowserRouter` paths like `/pieces/123` fail on reload. `HashRouter` works identically for all routes (`/board`, `/pieces/:id`, `/m/*`) without needing a custom protocol handler.
   - *Cost if wrong:* Low—one line in `src/main.tsx` if we later switch to a custom `cde://` protocol.
3. **Synchronous `today()` over the bridge:**
   - *Why:* `CdeApi.today()` is synchronous so components and hooks don't need an async boundary for "today's date". The preload bridge reads `today` once via `ipcRenderer.sendSync('cde:today')` (returning `MOCK_TODAY` while demo seed data is active, or the real system date when starting empty—configurable so seed dates always line up).
   - *Cost if wrong:* Low—isolated to one helper in `electron/main/`.
4. **Hybrid SQLite table shape (`id` + key filter columns + `data` JSON column):**
   - *Why:* Matches the 12 keys of `Tables` in `src/domain/types.ts` plus `agent_changes` and `app_state`. Preserves exact row shapes for `Tx`, receipts, and Undo `after`-state comparisons without rewriting Phase 1's domain or store logic.
   - *Cost if wrong:* Medium only if Phase 4/5 needs complex SQL joins on deeply nested fields (e.g. individual script blocks); easily handled later with a Drizzle migration adding generated or extracted columns.
5. **Local API discovery file (`<userData>/api.json`, mode `0o600`):**
   - *Why:* Standard macOS pattern for a local companion CLI (`cde-mcp` in Phase 3) to find the random port and bearer token without hardcoding a port that might conflict.
   - *Cost if wrong:* Low—just a file path contract with Phase 3.

---

### Task 1 (P2.1): The Mac Window

**Goal:** Boot CDE inside a native macOS Electron window using `electron-vite` (both dev with hot reload and built app), started from the terminal, while keeping `npm run dev` (browser demo) unchanged.

**Files to create / update:**
- `package.json`: pin `electron`, `electron-vite`; add scripts `dev:app` (`electron-vite dev`), `build:app` (`electron-vite build`), `start:app` (`electron-vite preview`); add `main: "./out/main/index.js"`.
- `electron.vite.config.ts`: configure `main`, `preload`, and `renderer` (pointing renderer root at `.` / `index.html`, reusing React + Tailwind plugins).
- `tsconfig.node.json` (and update `npm run typecheck` to run both `tsc --noEmit` and `tsc -p tsconfig.node.json --noEmit`).
- `eslint.config.js`: include `electron/**/*.ts` and ignore `out/`.
- `electron/main/index.ts`: create the Mac `BrowserWindow` (default 1440 × 900, min 1024 × 680, macOS titlebar/inset feel, `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`), load `ELECTRON_RENDERER_URL` in dev or `out/renderer/index.html` in built mode, plus a basic macOS app menu with a "Window → Open Phone Window" item (390 × 844 loading `/m`).
- `electron/preload/index.ts`: minimal typed preload stub exposing `window.cde` (ready for P2.2).
- `src/main.tsx`: use `HashRouter` when running inside Electron (`'cde' in window`) so built `file://` loads and reloads work cleanly on every route.
- `CLAUDE.md`: update the "Current phase" section so it reflects Phase 2 (lifting the Phase 1 "no Electron" rule per `docs/HANDOVER.md`).

**Steps:**
- [ ] Create branch `phase2-desktop` from `main`.
- [ ] Install pinned `electron` and `electron-vite`; verify they install cleanly on Node 25 / macOS.
- [ ] Add `electron.vite.config.ts`, `tsconfig.node.json`, `electron/main/index.ts`, and `electron/preload/index.ts`.
- [ ] Wire `HashRouter` detection in `src/main.tsx` and update `eslint.config.js` + `CLAUDE.md`.
- [ ] Verify:
  - `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run build:app` all pass.
  - Launch the app with `npm run dev:app` and `npm run start:app`: the Board opens cleanly in a native Mac window.
  - Open `npm run dev` in the browser: every Phase 1 check still passes.
- [ ] Commit `P2.1: native Mac window with Electron and electron-vite`.

**Done when:** The board opens in the app window (dev and built) and every Phase 1 check still passes in the browser.

---

### Task 2 (P2.2): The Backend Moves Into the App

**Goal:** Move the Phase 1 store, tools, writes, and scripted agent into Electron's main process behind `CdeService`, connect all renderer windows through the single typed IPC bridge (`cde:call` + `cde:event`), and persist to a single JSON file in `app.getPath('userData')` for now.

**Files to create / update:**
- `src/api/bridge.ts` (shared types for `window.cde`: `call(method, args)`, `on(listener)`, `today()`).
- `src/api/ipc.ts`: `createIpcApi(bridge)` implementing `CdeApi` by forwarding every async method over `cde:call` and wiring `subscribe` to `cde:event`.
- `src/api/index.ts`: return `createIpcApi(window.cde)` when running in Electron, or `createMockApi({ storage: localStorage })` in the browser.
- `electron/main/jsonStorage.ts`: simple synchronous JSON file adapter (`<userData>/cde-data.json`, atomic write via temp file + rename) implementing the `Storage` interface `createStore` expects—starting empty on first launch (per design: no browser localStorage migration; demo data one click away in Setup › Advanced).
- `electron/main/service.ts`: `createCdeService()` hosting `createMockApi` in the main process (with `latency: [0, 0]` for snappy local calls, keeping scripted agent delays realistic), broadcasting every `DbEvent` to all open `BrowserWindow`s via `webContents.send('cde:event', event)`.
- `electron/main/ipc.ts`: registers `ipcMain.handle('cde:call', ...)` (allowlisted to `CdeApi` methods only, serialising errors cleanly) and `ipcMain.on('cde:today', ...)`.
- `electron/preload/index.ts`: exposes `window.cde` via `contextBridge.exposeInMainWorld`.
- `electron/main/ipc.test.ts` (or `src/api/ipc.test.ts`): unit tests for the IPC client/dispatcher round-trip, method allowlist, error propagation, and `DbEvent` broadcast.

**Steps:**
- [ ] Define `CdeBridge` types and implement `createIpcApi` + `src/api/index.ts` switch.
- [ ] Implement `jsonStorage.ts`, `service.ts`, and `ipc.ts` in `electron/main/`; wire them into `electron/main/index.ts` and `electron/preload/index.ts`.
- [ ] Confirm `Window → Open Phone Window` opens `/m` in a second window connected to the same main-process `CdeService`.
- [ ] Add unit tests for the bridge and IPC dispatcher (included in `vitest`).
- [ ] Verify:
  - `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run build:app` pass.
  - In the Mac app: test Reset demo data, Start empty, Board/Calendar drag, Make it, scripted agent reply + Undo.
  - Open Mac window and Phone window side by side: edit a caption or idea note in the phone window and see it update immediately in the Mac window (and verify agent working state stays in sync across both windows).
- [ ] Commit `P2.2: run backend and scripted agent in main process over typed IPC`.

**Done when:** The Phase 1 flows work in the app, and an edit in the phone window shows in the Mac window.

---

### Task 3 (P2.3): Real Storage (SQLite + Drizzle)

**Goal:** Replace the temporary JSON file in the main process with a real SQLite database (`<userData>/cde.sqlite`) managed by `better-sqlite3` and Drizzle with versioned migrations. Every `store.write` and `store.undo` runs inside one SQLite transaction.

**Files to create / update:**
- `package.json`: pin `better-sqlite3`, `@types/better-sqlite3`, `drizzle-orm`, `drizzle-kit`; add `db:generate` script (`drizzle-kit generate`) and native module rebuild step if needed for Electron's Node ABI.
- `drizzle.config.ts`: points Drizzle Kit at `electron/main/db/schema.ts` and outputs migrations to `electron/main/db/migrations/`.
- `electron/main/db/schema.ts`: Drizzle SQLite tables:
  - 12 entity tables matching `Tables` (`pieces`, `outputs`, `blocks`, `scripts`, `shots`, `topics`, `finds`, `tasks`, `results`, `messages`, `ideas`, `idea_lists`), each with `id TEXT PRIMARY KEY`, key indexed filter columns (`piece_id`, `idea_id`, `stage`, `thread`, `at`, etc.), and `data TEXT NOT NULL` (JSON row).
  - `agent_changes` (`id TEXT PRIMARY KEY`, `at TEXT NOT NULL`, `tool TEXT NOT NULL`, `undone INTEGER NOT NULL`, `data TEXT NOT NULL`).
  - `app_state` (`key TEXT PRIMARY KEY`, `data TEXT NOT NULL`) storing `settings` and `meta`.
- `electron/main/db/migrations/`: initial generated migration (`0000_*.sql`) applied automatically on startup via Drizzle's `migrate()`.
- `electron/main/db/sqliteStore.ts`: implements the exact same `Store` interface (`read`, `snapshot`, `write`, `undo`, `reset`, `emit`, `subscribe`) backed by `better-sqlite3` + Drizzle:
  - Opens DB in WAL mode (`PRAGMA journal_mode = WAL`).
  - Runs Drizzle migrations on boot; seeds `emptyDb()` on a brand-new DB.
  - `write(fn, change)`: executes mutations + optional `AgentChange` insert in one `sqlite.transaction(...)`; rolls back automatically on throw.
  - `undo(id)`: runs all safety checks (later change, removed row, spawned piece, `after`-state mismatch so user edits are never lost) and applies reverse patches + marks `undone = true` in one transaction.
  - `reset('seed' | 'empty')`: clears and repopulates all tables in one transaction.
- `electron/main/service.ts`: swap `jsonStorage` for `createSqliteStore(dbPath)`.
- `electron/main/db/sqliteStore.test.ts`: run the Phase 1 store/agent/undo test suites against an in-memory SQLite DB (`:memory:`), plus persistence (close + reopen) and Undo-refuses-user-edits tests.

**Steps:**
- [ ] Install pinned `better-sqlite3`, `@types/better-sqlite3`, `drizzle-orm`, `drizzle-kit` and verify native module builds for both Node (Vitest) and Electron.
- [ ] Author `schema.ts`, `drizzle.config.ts`, and generate the initial migration.
- [ ] Implement `createSqliteStore` and wire it into `service.ts`.
- [ ] Add SQLite store tests covering transactions, rollback, persistence across reopen, `reset('seed' | 'empty')`, and Undo conflict refusal.
- [ ] Verify:
  - `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run build:app` pass.
  - In the Mac app: load demo data, edit a piece, trigger an agent change, quit the app completely, reopen it—everything persists; edit the agent-touched item and confirm Undo refuses without losing edits.
- [ ] Commit `P2.3: SQLite storage and Drizzle migrations in main process`.

**Done when:** Quitting and reopening keeps everything, Undo still refuses to lose the user's edits, and the store tests pass on SQLite.

---

### Task 4 (P2.4): The Local Door for the Agent (Local HTTP API)

**Goal:** Open a token-protected local HTTP API on `127.0.0.1` inside the main process that exposes the same named agent tools (from `docs/DOMAIN.md`), writes through `CdeService` with full receipts and Undo, and surfaces its status in Workspace › Setup › Advanced.

**Files to create / update:**
- `electron/main/httpApi.ts`: Node `http.createServer` listening on `127.0.0.1` port `0`:
  - Auth: requires `Authorization: Bearer <token>` on every route (constant-time compare); returns `401` otherwise.
  - Writes `<userData>/api.json` (`{ port, token, pid, startedAt }`) with `0o600` permissions on start; removes it on clean shutdown.
  - Routes:
    - `GET /health` → `{ ok: true, tools: [...] }`
    - `GET /snapshot` → current `Db` snapshot (read-only context for Phase 3's `cde-mcp`)
    - `POST /tools/:name` → validates tool name against the named tool registry (`reschedule`, `set_shot_list`, `fix_link_order`, `enter_results`, `save_draft`, etc.), runs the tool against `Store` (recording an `AgentChange` receipt and broadcasting `changed` to all windows), and returns `{ ok: true, result, change }`.
- `src/api/types.ts` & `src/api/mock/index.ts` & `electron/main/service.ts`: add optional read-only `getLocalApiStatus(): Promise<{ running: boolean; port?: number; toolCount: number }>` (returns `{ running: false, toolCount }` in the browser demo).
- `src/screens/workspace/SetupTab.tsx`: inside the folded **Advanced** section (product rule 14), show the real local API status (`127.0.0.1:<port> · N tools · token protected`) when running in the Mac app, while keeping the browser demo copy when in the browser.
- `electron/main/httpApi.test.ts`: tests rejecting missing/wrong token (`401`), calling a real tool (`reschedule` / moving a post) over HTTP, verifying the SQLite row moved, the `AgentChange` receipt was created, `DbEvent` fired, and Undo puts it back.

**Steps:**
- [ ] Build `electron/main/httpApi.ts` and tool dispatch map reusing the Phase 1 tool functions.
- [ ] Wire startup/shutdown into `electron/main/index.ts` and expose `getLocalApiStatus` through `CdeApi`.
- [ ] Update Workspace › Setup › Advanced to display the local API status using existing `src/ui` components.
- [ ] Write `httpApi.test.ts` covering auth, unknown tool (`404`), bad payload (`400`), moving a post, receipt creation, and Undo.
- [ ] Verify:
  - `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run build:app` pass.
  - With the Mac app open, use `curl` (reading port + token from `api.json`) to move a post: the Calendar/Board updates live, the receipt with Undo appears in the agent panel, and clicking Undo restores it.
- [ ] Commit `P2.4: token-protected local HTTP API for agent tools`.

**Done when:** A test client moves a post through the API and the receipt with Undo appears in the agent panel.

---

### Task 5 (P2.5): Real Files

**Goal:** Connect CDE to real folders and files on the Mac: native folder picker, reading and live-watching footage/photo folders from disk, remembering folders across restarts (with macOS security-scoped bookmarks where supported), writing exports to disk, and dropping files onto a piece.

**Files to create / update:**
- `electron/main/files.ts`:
  - `chooseFolder(kind)`: opens `dialog.showOpenDialog({ properties: ['openDirectory'], securityScopedBookmarks: true })`, scans video/photo files using `fileKind` from `src/domain/footage.ts` (names, types, modified dates—never copying files), stores folder path + bookmark in `app_state` so folders reopen across restarts.
  - Folder watcher (`fs.watch`, debounced): while a piece with a linked folder is active (or for linked folders on startup), refreshes the piece's `footage` list automatically when clips are added/renamed on disk and emits `changed`.
  - `saveExport({ filename, mime, content })`: opens `dialog.showSaveDialog` and writes the file to disk (returns `{ saved: boolean; path?: string }`).
  - `inspectDroppedFiles(paths)`: resolves dropped file paths (via `webUtils.getPathForFile` in preload) into `FootageFile` entries and links them to the piece without copying.
- `electron/preload/index.ts` & `src/api/bridge.ts`: expose `pathForFile(file: File): string` via Electron's `webUtils.getPathForFile`.
- `src/api/types.ts`, `src/api/mock/index.ts`, `src/api/ipc.ts`: add `saveExport` and `addDroppedFiles(pieceId, paths)` (keeping browser-demo fallbacks so `npm run dev` still works).
- `src/screens/piece/edit/EditTab.tsx` & `src/screens/piece/FolderBar.tsx` & `src/screens/workspace/DeviceSections.tsx`: wire `saveExport` for B-roll CSV / export slots and real file drop handling on pieces, keeping existing `src/ui` components.
- `electron/main/files.test.ts`: unit tests against temp directories (`os.tmpdir()`) verifying folder scanning, `Match by name`, watcher refresh on new file, and export file creation.

**Steps:**
- [ ] Implement `electron/main/files.ts` (folder scan, watcher, bookmark storage, export save, dropped file inspection).
- [ ] Wire `chooseFolder`, `saveExport`, and `addDroppedFiles` through IPC and preload (`webUtils.getPathForFile`).
- [ ] Connect `EditTab` / `FolderBar` / `DeviceSections` to the new capabilities with clean browser-demo fallbacks.
- [ ] Add unit tests in `electron/main/files.test.ts`.
- [ ] Verify:
  - `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run build:app` pass.
  - In the Mac app: pick a real folder on disk with clips named `SC01_T1.mp4`, etc. → clips list automatically; add a new file in Finder → list updates live; click **Match by name** → clips link to shots; drop a file onto a piece → it links; export B-roll CSV → file lands on disk; quit and reopen → folder is remembered.
- [ ] Commit `P2.5: native folder picker, live folder watch, file drop, and disk exports`.

**Done when:** Choosing a real folder lists its clips, Match by name links them to shots, and an export lands on disk.

---

### Task 6 (P2.6): Docs and the Phase 2 Check

**Goal:** Bring all project documentation in line with the finished Phase 2 desktop app, run a full end-to-end verification in both the Mac app and the browser demo, and run one fresh branch review before handing back for merge approval.

**Files to update:**
- `CLAUDE.md`: update Architecture, Stack, Commands (`dev:app`, `build:app`, `start:app`), and "Current phase" (Phase 2 done; ready for Phase 3).
- `docs/DOMAIN.md`: document SQLite persistence, `api.json` local HTTP door, and real folder/export behaviour.
- `docs/PRODUCT.md`: note Mac-native folder picker, exports, and second phone window where relevant.
- `docs/ROADMAP.md`: mark Phase 2 milestones P2.1–P2.6 done with date and summary.
- `docs/HANDOVER.md`: refresh "Where things stand" for Phase 3.

**Steps:**
- [ ] Update `CLAUDE.md`, `docs/DOMAIN.md`, `docs/PRODUCT.md`, `docs/ROADMAP.md`, and `docs/HANDOVER.md`.
- [ ] Run full automated checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run build:app`.
- [ ] Run full manual walkthrough in the built Mac app (`npm run start:app`):
  - Start empty → First run → New idea → Make it → Board & Calendar → Script & Shot list → Pick real folder → Match by name → Export to disk → Local HTTP API tool call + Undo → Phone window sync → Quit & reopen persistence.
  - Reset demo data → check Mac screens at 1440 × 900 and 1280 × 800, phone window at 390 px.
- [ ] Run browser demo check (`npm run dev`): verify seed data and Start empty still work cleanly.
- [ ] Run one fresh reviewer pass over the whole `phase2-desktop` branch diff, fix any issues found.
- [ ] Commit `P2.6: Phase 2 documentation and full verification`.

**Done when:** Typecheck, lint, tests and both builds pass, and the full walk works in the app.
