# Phase 4c Implementation Plan — QR-Paired Phone Companion (PWA)

Spec: [2026-12-15-phase4c-phone-companion-design.md](../specs/2026-12-15-phase4c-phone-companion-design.md)
Branch: `phase4c-phone-companion`
New dependency (awaiting approval): `qrcode` (pinned exact version, pure JS SVG generator).

---

## P4c.1 — Phone Companion Server (`electron/main/phoneServer.ts`)
**Files:**
- `electron/main/phoneServer.ts` + `electron/main/phoneServer.test.ts` — opt-in HTTP server with:
  - One-time 5-minute pairing code (`POST /pair` or `GET /pair?code=...` → sets `HttpOnly; SameSite=Strict` cookie and redirects to `/#/m`).
  - Authenticated `POST /api/call` with phone-safe method allowlist, `GET /api/today`, and `GET /api/events` (SSE live sync + heartbeats).
  - Static serving of `out/renderer/` (and `/manifest.webmanifest` for Add to Home Screen PWA), plus LAN + Tailscale IP detection via `os.networkInterfaces()`.
  - Persistent paired state in `<userData>/phone.json` (`0o600`), instant revoke + server close on unpair.

**Done when:**
- Unit tests verify pairing code exchange (one-time use + expiry), cookie auth rejection (`401`), phone-safe method allowlist blocking `resetDemo`/desktop dialogs (`403`), `POST /api/call` round-trip into SQLite, and live SSE `DbEvent` delivery.

---

## P4c.2 — Remote Phone Client & PWA Manifest (`src/api/remote.ts`)
**Files:**
- `src/api/remote.ts` + `src/api/remote.test.ts` — `CdeApi` implementation backed by `fetch('/api/call')` and `EventSource('/api/events')`, with automatic reconnect and graceful "Mac offline / unpaired" state.
- `src/api/index.ts` — auto-select `createRemoteApi()` when served from CDE's phone companion (e.g. `window.__CDE_REMOTE__` injected by `phoneServer.ts` into `index.html`), keeping Electron IPC and browser demo (`npm run dev`) untouched.
- `index.html` — add mobile viewport-fit & PWA meta tags (`apple-mobile-web-app-capable`, `theme-color`, `manifest` link when served from companion).

**Done when:**
- Unit tests verify `createRemoteApi` dispatches typed calls and forwards SSE events to subscribers.
- Opening the companion URL in a mobile browser loads `/m` against the Mac's real SQLite database with live two-way sync.

---

## P4c.3 — QR Pairing UI in Workspace › Setup & Phase 4c Check
**Files:**
- `src/api/types.ts`, `src/api/bridge.ts`, `src/api/mock/index.ts`, `electron/main/service.ts`, `electron/main/index.ts`, `src/hooks/useDb.ts` — expose `getPhoneSyncStatus()`, `startPhonePairing()` (returns QR SVG + LAN/Tailscale URL + expiry), and `unpairPhone()`.
- `src/screens/workspace/DeviceSections.tsx` — upgrade `PhoneSection` with real **Pair phone** QR code display, copyable URL, Tailscale hint, live paired device name + `lastSync`, and **Unpair** button.
- `docs/ROADMAP.md` — mark Phase 4c done.

**Done when:**
- Scanning the QR code in **Workspace › Setup › Phone** with a phone on the same Wi-Fi opens CDE's `/m` screens synced live with the Mac, and **Unpair** immediately disconnects the phone.
- `npm run typecheck && npm run lint && npm test && npm run build && npm run build:app` all pass, plus one fresh branch review before merging.
