# Phase 4d: Native iPhone App (SwiftUI)

Date: 2026-12-15
Status: Proposed (awaiting approval)
Branch: `phase4d-ios-swiftui`

## Goal

Build a polished, native **SwiftUI iPhone app** (`ios/CDE/`) that pairs with CDE on your Mac via QR code and syncs live over your local Wi-Fi (or Tailscale away from home) — zero third-party iOS packages, zero cloud accounts, zero App Store setup required to install on your own iPhone via Xcode.

## Key Design Decisions

1. **Pure Apple-Native Stack (`ios/CDE/`)**
   - **SwiftUI** targeting **iOS 18.0+** (built with Xcode 26.3, verified on iPhone 16 Pro / iPhone 17 Pro Simulator).
   - **Zero third-party dependencies:** uses Apple's built-in frameworks only:
     - `SwiftUI` (UI, haptics, native sheets & navigation)
     - `Foundation` / `URLSession` (typed JSON-RPC to `/api/call` + streaming SSE `/api/events` via `URLSession.bytes`)
     - `Security` (iOS Keychain for the paired Mac session token)
     - `AVFoundation` (native camera QR code scanner for pairing)
     - `UserNotifications` (real local iOS notifications for scheduled posts and shoots — works even when the app is closed!)

2. **Reuses Phase 4c Mac Companion Server (`phoneServer.ts`)**
   - Adds `Authorization: Bearer <sessionToken>` support alongside the existing `cde_phone` cookie in `electron/main/phoneServer.ts` (and includes `sessionToken` in the `POST /pair` JSON response) so the iOS app stores its token cleanly in the iOS Keychain.
   - Keeps all existing security guardrails intact: opt-in server, 5-minute one-time pairing codes, phone-safe method allowlist, and instant Unpair revocation.

3. **Creator-First iPhone Screens (4 Tabs)**
   - **Today:** Upcoming posts with one-tap **Copy caption** (with haptic confirmation) and **I posted it**, shoots scheduled today, and automatic local iOS reminder notifications.
   - **Ideas:** Quick `+` idea capture (synced instantly to your Mac with `fromPhone: true`), browse Ideas & Finds, swipe to remove.
   - **Board:** Active pieces by stage; tap any piece for a clean **Script** reader, interactive **Shot list** (tick shots while filming), and **Publish kit**.
   - **Agent:** Full chat with your Mac's active AI provider (Claude Code, Codex, or Antigravity), live `Thinking…` activity indicator, interactive **Pitch Cards** (Save / Talk), receipts with **Undo**, and **Retry** on failed turns.

4. **Visual Language**
   - Follows CDE's calm, high-craft aesthetic (`docs/DESIGN.md`): crisp typography, quiet surfaces, generous touch targets, native iOS haptics, and zero developer jargon.
