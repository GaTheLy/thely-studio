# Phase 4d Implementation Plan — Native iPhone App (SwiftUI)

Spec: [2026-12-15-phase4d-ios-swiftui-design.md](../specs/2026-12-15-phase4d-ios-swiftui-design.md)
Branch: `phase4d-ios-swiftui` (branched from `main` after merging `phase4c-phone-companion`)
Zero third-party iOS dependencies.

---

## P4d.1 — Bearer Auth + SwiftUI App Shell, Keychain & QR Pairing
**Files:**
- `electron/main/phoneServer.ts` + `phoneServer.test.ts` — accept `Authorization: Bearer <token>` on `/api/*` alongside cookie auth, and return `sessionToken` in `POST /pair` JSON response.
- `ios/CDE/CDE.xcodeproj` + `ios/CDE/CDE/` — clean SwiftUI iOS 18+ app:
  - `Models/CdeModels.swift` — `Codable` domain types matching CDE's `Db` snapshot (`Piece`, `Output`, `Idea`, `Find`, `Shot`, `Script`, `Task`, `ChatMessage`, `AgentChange`, `Settings`).
  - `Services/KeychainStore.swift` — stores `{ baseURL, token, deviceName }` securely in iOS Keychain.
  - `Services/CdeClient.swift` — `@Observable` store with `pair(url:)`, typed `call(method:args:)`, live SSE `/api/events` streaming (`URLSession.bytes`), auto-reconnect on foreground, and `unpair()`.
  - `Views/PairingView.swift` + `Views/QrScannerView.swift` — native `AVFoundation` QR scanner + paste-link fallback for Simulator testing.

**Done when:**
- `phoneServer.test.ts` passes with Bearer token auth tests.
- `xcodebuild -project ios/CDE/CDE.xcodeproj -scheme CDE -destination 'platform=iOS Simulator,name=iPhone 16 Pro' build` succeeds cleanly.

---

## P4d.2 — Today, Quick Idea Capture & Local iOS Notifications
**Files:**
- `ios/CDE/CDE/Services/ReminderScheduler.swift` — schedules local `UNUserNotificationCenter` notifications for upcoming scheduled posts (`reminder-set`) and shoot blocks.
- `ios/CDE/CDE/Views/TodayView.swift` — today's posts with one-tap **Copy caption** (with `UINotificationFeedbackGenerator` haptic) + **I posted it**, today's shoot/work blocks, and connection/sync status.
- `ios/CDE/CDE/Views/IdeasView.swift` — segmented **Ideas / Finds** list, quick `+ New idea` sheet (`createIdea` with `fromPhone: true`), and swipe-to-delete.

**Done when:**
- Builds cleanly in `xcodebuild`; Today & Ideas sync live with the Mac companion server.

---

## P4d.3 — Board, Piece Script, Shot List & Publish Kit
**Files:**
- `ios/CDE/CDE/Views/BoardView.swift` — active pieces grouped by stage with clean format/date metadata.
- `ios/CDE/CDE/Views/PieceDetailView.swift` — segmented tabs for **Script** (readable filming/teleprompter layout), **Shots** (check off shots while filming), and **Publish kit** (copy captions/hashtags + mark posted).

**Done when:**
- Builds cleanly in `xcodebuild`; checking off a shot or marking a post out updates the Mac app live over SSE.

---

## P4d.4 — Native Agent Chat, Settings & Final Verification
**Files:**
- `ios/CDE/CDE/Views/AgentView.swift` — native chat thread with live `Thinking…` / tool activity pill, interactive **Pitch Cards** (Save / Talk), receipts with **Undo**, and **Retry** on failed turns.
- `ios/CDE/CDE/Views/SettingsSheet.swift` — paired Mac info, notification toggle, and **Unpair**.
- `docs/ROADMAP.md` — add Phase 4d (Native iPhone App) milestone entry.

**Done when:**
- Full `xcodebuild` build passes for iOS Simulator, `npm run typecheck && npm run lint && npm test && npm run build && npm run build:app` all pass, and a fresh branch review is completed.
