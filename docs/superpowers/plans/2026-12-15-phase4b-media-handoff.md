# Phase 4b Implementation Plan — Media Preview, Clip Metadata & Editor Handoff

Spec: [2026-12-15-phase4b-media-handoff-design.md](../specs/2026-12-15-phase4b-media-handoff-design.md)
Branch: `phase4b-media-handoff`
Zero new npm dependencies.

---

## P4b.1 — Real clip durations & frame rates (`ffprobe` + `mdls`)
**Files:**
- `src/domain/types.ts` — add optional `fps?: number`, `width?: number`, `height?: number` to `FootageFile` (alongside existing `durationSec?: number`), and optional `path?: string` on `Piece['exports'][slot]` so linked export files retain their real disk path alongside display `name`.
- `electron/main/media/probe.ts` + `probe.test.ts` — pure parsers + cached async/sync metadata prober (`ffprobe` primary, `/usr/bin/mdls` fallback, 3s timeout, `(path, mtimeMs, size)` cache).
- `electron/main/fsHelpers.ts` — enrich `scanFolder` with probed metadata (`durationSec`, `fps`, `width`, `height`) without blocking or copying files.
- `src/domain/edit.ts` — include `durationSec` on `BrollRow` and compute total rough-cut runtime (`roughCutSec`).
- `src/screens/piece/edit/EditTab.tsx` + `src/screens/piece/ShotRow.tsx` — display real clip durations and total rough-cut runtime.

**Done when:**
- Unit tests verify `ffprobe` JSON and `mdls` output parsing, fallback behavior, and cache hits.
- Linking a real Mac folder with `.mp4`/`.mov` files shows real durations in **Shot list** and **Edit › B-roll** and sums total rough-cut time.

---

## P4b.2 — Live Video / Photo Preview (`cde-media://`)
**Files:**
- `electron/main/media/protocol.ts` + `protocol.test.ts` — secure read-only `cde-media://` protocol handler with HTTP `Range` support (for `<video>` seeking), strict allowlist check against files actually linked in SQLite (`piece.footageFolder` / `piece.exports`), and `403` on unlinked or traversal paths.
- `electron/main/index.ts` — register `cde-media` scheme as privileged (`stream: true`, `supportFetchAPI: true`) and attach handler.
- `src/screens/piece/edit/MediaPreview.tsx` — sticky right-side video/photo viewer with `<video controls>` / `<img>`, slot switcher (`Master cut`, `Vertical cut`, `Cut`, or clicked B-roll take), real duration + aspect ratio badge, and browser-demo fallback.
- `src/screens/piece/edit/EditTab.tsx` — two-column responsive layout (Edit sections on the left, live **Preview** on the right) + clicking a B-roll row selects that take in the preview.
- `src/screens/piece/FileDrop` integration — preserve real file path (`webUtils.getPathForFile`) when dropping into **Exports** so the dropped master/vertical video previews immediately.

**Done when:**
- Unit tests verify `cde-media://` allows linked files, supports byte ranges, and rejects unlinked or `..` traversal paths with `403`.
- Dropping a real `.mp4`/`.mov` or `.png`/`.jpg` into **Edit › Exports** (or clicking a linked B-roll take) plays/displays it live in the right-side Preview pane.

---

## P4b.3 — Real Editor Timeline Exports + Native Print
**Files:**
- `src/domain/timelines.ts` + `timelines.test.ts` — pure generators for:
  - **FCPXML v1.10** (`.fcpxml`) for Final Cut Pro & DaVinci Resolve
  - **Premiere / FCP7 XML** (`.xml`) for Adobe Premiere Pro & DaVinci Resolve
  - **CapCut ordered folder manifest** (`01_SC01_T2.mp4` + `shot-map.txt`)
- `electron/main/files.ts` + `src/api/types.ts` + `src/api/bridge.ts` + `src/hooks/useDb.ts` — add `exportCapCutFolder(pieceId)` (folder picker + hardlink/symlink with cross-volume copy fallback) and `printHtml(title, html)` (Electron native print window, replacing blocked `window.open`).
- `src/screens/piece/edit/EditTab.tsx` — replace the placeholder note with working export buttons (**Final Cut / Resolve `.fcpxml`**, **Premiere `.xml`**, **CapCut folder**, **B-roll `.csv`**, and working **Print**).

**Done when:**
- Unit tests validate well-formed XML structure, escaped titles/paths, real clip durations/timebases, and CapCut numbering.
- All 4 export formats save cleanly to disk from the Mac app, and **Print** opens macOS's native print dialog.

---

## P4b.4 — Real 48-Hour Analytics Screenshot Reading & Phase 4b Check
**Files:**
- `src/api/types.ts` + `src/api/bridge.ts` + `src/api/mock/index.ts` + `electron/main/files.ts` + `electron/main/service.ts` — extend `readScreenshot(pieceId, filePath?)`: in the Mac app, when a real image file is dropped or picked via native image picker, copy/stage it inside `<userData>/agent-workspace/screenshots/` (read-only for the agent) and trigger a grounded turn on the piece's thread instructing the active AI provider to read visible metrics and call `enter_results` (with receipt + Undo).
- `src/screens/piece/results/ResultsTab.tsx` — pass dropped/picked image path into `readScreenshot`, show progress, and keep mock behavior in browser demo.
- `docs/ROADMAP.md` — mark Phase 4b done.

**Done when:**
- Dropping or picking a real analytics screenshot on **Results** invokes the active AI provider and records real numbers via `enter_results` with a receipt + Undo.
- `npm run typecheck && npm run lint && npm test && npm run build && npm run build:app` all pass, plus one fresh branch review before merging.
