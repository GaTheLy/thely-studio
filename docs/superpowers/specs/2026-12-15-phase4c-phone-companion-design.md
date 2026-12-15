# Phase 4c: QR-Paired Phone Companion (LAN / Tailscale PWA)

Date: 2026-12-15
Status: Proposed (awaiting approval)
Branch: `phase4c-phone-companion`

## Goal

Let creators open CDE's real `/m` mobile screens on their physical iPhone or Android phone — paired in 5 seconds by scanning a QR code in **Workspace › Setup** — with live two-way sync to their Mac's SQLite database, zero app-store setup, and zero cloud accounts.

## Architecture (T3 Code / Local-First Pattern)

1. **Phone Companion Server inside Electron (`electron/main/phoneServer.ts`)**
   - Opt-in HTTP server bound to `0.0.0.0` (only started when the creator enables Phone Sync / pairs a phone; stopped immediately when unpaired).
   - Serves:
     - **Static `/m` mobile app** (the built `out/renderer/` bundle, or proxies Vite in `dev:app`), plus a Web App Manifest (`/manifest.webmanifest`) so iOS Safari and Android Chrome can **Add to Home Screen** as a fullscreen PWA.
     - **`POST /pair`** — exchanges a short-lived one-time pairing code (embedded in the QR code URL) for an `HttpOnly`, `SameSite=Strict` session cookie (backed by a random 32-byte token stored in `<userData>/phone.json` with `0o600` permissions).
     - **`POST /api/call`** — authenticated JSON-RPC bridge calling `service.dispatch(method, args)` over a **phone-safe method allowlist** (excludes desktop-only file dialogs like `chooseFolder`, `chooseMediaFile`, `saveExport`, `exportCapCutFolder`, `printHtml`, `resetDemo`).
     - **`GET /api/events`** — authenticated Server-Sent Events (SSE) stream pushing live `DbEvent`s (`change`, `agent`, `activity`) from `service.store.subscribe(...)` to the phone, updating `settings.phone.lastSync` automatically.
     - **`GET /api/today`** — returns `serviceToday(store)`.

2. **Remote HTTP Client (`src/api/remote.ts` + `src/api/index.ts`)**
   - When the renderer runs in a normal phone browser served by CDE's companion server (detected via a lightweight `/api/today` or `meta` flag — no `window.cde`), `src/api/index.ts` automatically uses `createRemoteApi()` instead of `createMockApi()`:
     - Sends all `CdeApi` calls to `POST /api/call` (with credentials/cookie).
     - Subscribes to `GET /api/events` (`EventSource`) for real-time cross-device sync (edits on your phone appear instantly on your Mac, and Mac edits appear instantly on your phone).
   - Browser demo (`npm run dev` on localhost without `/api/call`) continues using `createMockApi({ storage: localStorage })` untouched.

3. **QR Code Pairing UX (`Workspace › Setup › Phone`)**
   - **DeviceSections.tsx (`PhoneSection`):**
     - Clicking **Pair phone** starts the companion server, generates a fresh one-time pairing token (valid for 5 minutes), detects your Mac's LAN IP (and Tailscale `100.x.y.z` IP if present!), and renders a clean scannable **QR code** + copyable URL right in **Workspace › Setup › Phone**.
     - Scanning the QR code on iPhone/Android opens `http://<mac-ip>:<port>/pair?code=<one-time-code>`, sets the session cookie, redirects straight to `/#/m`, marks the phone as paired on your Mac, and updates **Last synced** live.
     - Clicking **Unpair** revokes the session token, stops the companion server immediately, and logs the phone out.

4. **Security Guardrails**
   - Companion server is **OFF by default** until the creator clicks **Pair phone**.
   - One-time pairing codes expire in 5 minutes and are invalidated immediately after first use.
   - Constant-time token comparison (`timingSafeEqual`); `phone.json` written with `0o600`.
   - Phone API allowlist blocks destructive/desktop-only methods (`resetDemo`, native Mac dialogs, local file exports).
   - Unpairing immediately revokes all phone sessions and closes the listening socket.

## Dependencies
- **1 tiny pure-JS dependency:** `qrcode` (pinned exact version, plus `@types/qrcode` in devDependencies) to generate clean crisp SVG QR codes locally with zero external API calls.

## Non-Goals (Deferred)
- Locked-screen native iOS/Android push notifications and a hosted cloud relay (can be added later on top of this same companion API).
