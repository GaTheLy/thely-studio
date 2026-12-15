# Phase 4b: Media Preview, Real Clip Metadata & Editor Handoff

Date: 2026-12-15
Status: Proposed (awaiting approval)
Branch: `phase4b-media-handoff`

## Goal

Turn CDE's media workflow (**Shot list**, **Edit**, **Publish kit**, and **Results**) from filename-only placeholders into a real creator media studio — while keeping CDE lightweight (zero new npm dependencies, zero copied footage, zero platform logins).

## Key Design Decisions

1. **Real clip metadata (`ffprobe` + macOS `mdls` fallback)**
   - When CDE scans or watches a linked footage folder, it reads real `durationSec`, `fps`, `width`, and `height` per clip.
   - Uses `ffprobe` when installed on the Mac (frame-accurate), falling back to macOS's built-in `/usr/bin/mdls` (zero-install on every Mac).
   - Never copies, moves, or modifies any file on disk; results are cached in memory by `(path, mtimeMs, size)` so repeated folder refreshes stay instant.
   - Surfaces real clip durations in **Shot list** and **Edit › B-roll**, plus total rough-cut runtime.

2. **Live Video / Photo Preview (`cde-media://`)**
   - Adds a sticky **Preview** panel on the right side of **Piece › Edit** (and a preview inside **Publish kit** when an export is linked) so the creator can watch/scrub the final `Master cut` / `Vertical cut` or inspect any linked clip/photo before publishing.
   - Supports switching between linked export slots (`Master cut`, `Vertical cut`, `Cut`) or clicking any linked take in the B-roll table to preview it immediately.
   - **Security:** Served via a custom read-only Electron protocol (`cde-media://`) with HTTP `Range` support (required for `<video>` scrubbing). The protocol handler **only** serves files whose resolved `realpath` matches a file linked on a piece in SQLite (`piece.footageFolder` + `piece.footage` or `piece.exports`). Path traversal and unlinked paths return `403`.
   - **Browser demo (`npm run dev`):** Gracefully renders a calm placeholder explaining that live local video/photo preview runs in the Mac app.

3. **Real Editor Timeline Exports + Native Print**
   - **FCPXML (`.fcpxml`):** Apple Final Cut Pro XML v1.10 — imports directly into **Final Cut Pro** and **DaVinci Resolve**, placing kept takes in script order with real clip durations and `file://` references to the footage on disk.
   - **Premiere XML (`.xml`):** Final Cut 7 XML — imports directly into **Adobe Premiere Pro** and **DaVinci Resolve**.
   - **CapCut ordered folder:** Creates a user-chosen folder containing numbered links (`01_SC01_T2.mp4`, `02_SC02_T1.mp4`, ...) plus a `shot-map.txt` so the creator can drag the whole folder into CapCut in exact script order. Uses hardlinks/symlinks when possible (zero disk duplication), falling back to copy only across volumes.
   - **Native Print:** Fixes `EditTab.tsx`'s **Print** button (previously blocked by Electron's `setWindowOpenHandler`) using an IPC-backed hidden print window in Electron, while keeping `window.print()` working in the browser demo.

4. **Real 48-Hour Screenshot Reading (Piece › Results)**
   - Dropping or picking a real analytics screenshot (`.png`, `.jpg`, `.webp`) on **Piece › Results** passes the local image path to the active AI provider (Claude Code / Antigravity / Codex) with strict instructions to read only visible numbers (`views`, `likes`, `saves`, `comments`, `follows`) for posted outputs and record them via `enter_results` (with receipt + Undo).
   - Product Rule 10 preserved: if a metric isn't visible in the screenshot, the agent leaves it blank rather than guessing.
   - Demo/mock mode keeps the existing deterministic stub so `npm run dev` and unit tests remain green.

## Non-Goals (Deferred)
- Local `whisper.cpp` speech-to-text transcription and `sharp` photo cropping (deferred to a future Phase 4b+ if needed, avoiding 150 MB–1.5 GB model downloads and native binary packaging overhead).
- Platform OAuth APIs (YouTube/Instagram/TikTok/LinkedIn) — screenshots work across all 7 platforms with zero logins.
