# Phone app: CDE in your pocket

Date: 14 December 2026. Status: design, awaiting approval.

## Why

The phone app built in M8 (Capture, Shoot, Today) feels like a different product from CDE. It can't open an idea, read a script or talk to the agent, and it can't edit anything the Mac made. The product owner uses Orca's phone app to check on work, prompt the agent, approve its proposals and answer its questions while away from the desk, and wants the same for creators. The headline use: talking an idea through with the agent when the Mac is at home.

Inspiration: Orca (`stablyai/orca`) and T3 Code (`pingdotgg/t3code`). In both, the desktop runs the user's own agent and owns the data, and the phone is a full client of it: a feed of what needs you, the agent's conversations, approvals, replies by voice, and most of the desktop's objects. Both ship the phone as a React Native app talking to the desktop over a relay.

## Goals

- The phone is CDE on a smaller screen: the same ideas, pieces, scripts, captions and agent threads, the same words, the same product rules.
- Anything you can open on the Mac you can open on the phone. Anything you can read there you can edit, unless the job needs the Mac's files or a large screen.
- You can talk to the agent from the phone, about anything it can help with on the Mac, and approve or change what it proposes.
- What needs you (a proposal, a question, a post going out, a shoot) is the first thing you see.
- Phase 1 stays a web prototype at `/m`, built so the phase 4 React Native app only has to redraw the screens.

## Non-goals (this round)

- A real iPhone app, push notifications, a relay, sync between devices. These are phase 4 (see Roadmap changes).
- Phone-only features the Mac doesn't have. The phone shows the Mac's objects, it doesn't invent new ones.
- Workspace settings on the phone.

## Anti-goals

- Anything the agent proposes on the phone that can only be accepted or rejected, not changed (rule 1).
- Phone screens with their own rules or data logic. That is what makes the later rewrite expensive and lets the two apps drift.
- A second idea of a "chat" separate from the Mac's agent threads. A conversation started on the train is the same thread you see in the Mac's panel.

## Constraints

- Phase 1 rules in `CLAUDE.md`: browser only, mock backend behind `CdeApi`, no network.
- Screens use only `src/ui` and tokens. New components go into `src/ui` and `docs/DESIGN.md` first.
- All 14 product rules apply on the phone, in particular 1 (edit by hand where it's shown), 3 (receipt and Undo next to what changed), 4 (nothing reaches the board without approval), 8 (reminders, "I posted it").
- Hit targets at least 44 px. Phone width 390 px (`w-phone`).

## Approaches

Shipping target: a Mac app (Electron, wrapping today's web code) and an iPhone app in the App Store. Orca and T3 Code both build the phone in React Native, and so will CDE: Shoot needs the camera, Capture the share sheet and microphone, and notifications need native code. A web page wrapped in an app shell feels like a website and meets resistance in App Store review.

React Native can't use the Mac's web components. Whatever we build, what the two apps share is `src/domain`, the `CdeApi` contract, the data hooks, the tokens and the copy. The screens are drawn twice.

1. **Web prototype now, React Native later (chosen).** Keep building the phone as web pages at `/m`, with one rule: phone screens hold no logic. Every rule and every read or write goes through `src/domain` and the hooks. In phase 4 only the screens are redrawn. Phase 1 stays fast to change while the flows are being settled.
2. **Expo now.** Start the phone as an Expo app that also runs in the browser, in a monorepo with the Mac app, the way Orca and T3 Code are laid out. Nothing is rewritten later, but it brings a second toolkit, a repo reorganisation and a React Native `src/ui` into the middle of phase 1.
3. Considered earlier and dropped once the App Store target was known: Mac screens that adapt to phone width (A), and shared web editing parts with phone page frames (C). Both only share code if the phone stays a web page.

The product owner chose 1.

## Design

### Layout (chosen from three mockups: "Today, then the Mac's sections")

Bottom tabs: **Today, Ideas, Board, Calendar, Agent**. A **+** button floats above the tabs on Today, Ideas and Board.

```
Today                     Sat 12 Dec
┌──────────────────────────────────┐
│ ● 2 things need you              │   agent proposals, questions
│   A proposal and a question  Open│
└──────────────────────────────────┘
Schedule
  14:00  Shoot B-roll · Phone in another room
  19:00  Post to TikTok · My 2026 desk tour
Pick up where you left off
  Chat: Four-day week idea · 2 h ago
  Script: I let my calendar… · edited on your Mac
                                (+)
 Today  Ideas  Board  Calendar  Agent
```

### Today (`/m`, `/m/today`)

- **Needs you:** every agent message with an open choice (a Fill my week proposal not yet made or dismissed, an overload choice not yet picked), plus slipping pieces (`slips()` in `src/domain/slips.ts`, rule 13). A choice opens its thread at that message; a slip opens the piece, where its options are. Hidden when there's nothing. (The mock agent has no free-form questions; the mockups' "Which hook do you prefer?" is the script's hook options, which live on the Script tab.)
- **Schedule:** today's work blocks (shoot, edit, B-roll, export), posts with a reminder set, and tasks due today, in time order. A shoot opens Shoot for that piece. A post expands into today's reminder card (caption to copy, cover text, "Open TikTok", "I posted it", "Remind me in 30 minutes"). A task can be ticked. Below it, "Coming up" for the next seven days' posts, and the existing line counting posts with no reminder yet.
- **Pick up where you left off:** the two or three most recent things you touched on either device: threads with new messages, and pieces whose script changed. Builder decides exactly what counts, from data the db already has.
- The derivations (`needsYou`, `daySchedule`, `recent`) are pure functions in `src/domain/phone.ts`, with tests.

### Ideas (`/m/ideas`, `/m/ideas/:ideaId`, `/m/ideas/finds`)

- The idea bank as a list, with the lists as filter chips and a switch to Finds.
- An idea page is the Mac's idea page stacked: title, **Make it** (and "Make another format"), **Chat** (opens the idea's thread), lists as tags, notes, Before you make it, Sources, Made as, Remove idea. Everything edits in place, as on the Mac.
- Make it opens a bottom sheet, as tall as its content, with the same form and suggested dates as the Mac's Make it.

### Board (`/m/board`, `/m/pieces/:id`)

- The six stages as stacked sections, each listing its pieces (format dot, title, one-line status). Moving a piece to another stage is a menu on the piece, not a drag.
- A piece page has the Mac's tabs, adjusted:
  - **Script:** Doc view, editable, with comments and the agent's suggestions to accept or dismiss. Two columns and Timed are shown as stacked blocks of the same text, so nothing is lost (rule 12). The style switch stays on the Mac.
  - **Shot list:** read only, with **Start filming** opening Shoot. Building or reordering the list is Mac only.
  - **Research:** notes, prep, sources, editable.
  - **Publish:** each post's caption, cover text, hashtags and time, editable; set reminders.
  - **Results:** type in the numbers.
  - **Edit** (footage, exports): a line saying "Open this on your Mac. It works with the footage files there." The one exception is a slip: its options live on the Mac's Edit tab today, so on the phone they show at the top of the piece page, from the same component and `resolveSlip`. Picking one works from the phone.
- Agent receipts sit next to what they changed, with Undo (rule 3).

### Calendar (`/m/calendar`)

- An agenda, not a grid: days down the page, each with its posts, shoot, edit, B-roll and export items, from the same derivation the Mac's calendar uses (rule 7). Like the Mac's calendar it shows no tasks; tasks due today show on Today. Week and month ranges.
- Tapping an item opens its piece. Changing a date is a date field on the item, which runs the same checks as dragging on the Mac (rule 9, days off). As on the Mac, a teaser moved before what it links to is not refused: the move goes through and the agent catches the link order.

### Agent (`/m/agent`, `/m/agent/:thread`)

- A list of threads: **Waiting on you** first (threads with an open choice), then **Recent**. These are the Mac panel's threads: one per idea (`idea:<id>`), one per piece (`piece:<id>`), `board` and `ideas`. No new kind of thread.
- A thread is the Mac's agent panel at full screen: messages, receipts with Undo, proposal cards with editable rows, overload choices, research and brief cards, and a composer with simulated voice input (the same as Capture's). A link at the top opens the idea or piece.
- **New chat** (from the list and from +) asks what it's about: your ideas, your week, an idea or a piece. It opens that thread.
- Status at the top: **Mac awake** or **Mac asleep**. In phase 1 a demo button under it puts the Mac to sleep. While asleep, messages you send are saved and marked "Waiting for your Mac"; the agent doesn't answer. When the Mac wakes, it answers them in order. The state is stored in the mock db so both windows agree; it is demo state, not a setting.

### + (any tab that shows it)

A sheet with: **New idea** (type or hold to talk, what Capture does today), **Save a link** (what Share does today), **New chat**.

### Shoot (`/m/shoot/:pieceId`)

Unchanged from M8. Reached from a shoot on Today or from a piece's shot list, not from a tab.

### Mac only

Matching footage, exports, building a shot list, switching script style, Workspace. The phone says so in one line where these would appear, and never hides that the thing exists.

### Mac and phone stay in step

Open the Mac in one window and `/m` in another. A change in either shows in the other within a second. The mock store listens for the browser's `storage` event on its key, reloads, and emits a db event so the hooks refetch. A few lines in `src/api/mock/store.ts`.

### Old addresses

`/m/capture` opens Today with the + sheet on New idea; `/m/share` opens it on Save a link; `/m/shoot` redirects to Today.

## How the code is arranged

- `src/mobile/` holds the phone's page layouts and its shell (tabs, +, header). These files contain layout only.
- Logic lives in `src/domain` (pure, tested) and the hooks. Where a phone page needs something the Mac computes inside a component today, move that into `src/domain` or a hook first, and have both use it.
- In the web prototype, phone pages may reuse the Mac's existing web components (`IdeaNotes`, `BriefLists`, `IdeaLists`, `ProposalCardView`, the script editor, the agent message list) where they work at 390 px. That keeps behaviour identical now. They'll be redrawn in React Native in phase 4 anyway.
- The agent panel's message list and composer come out of `src/shell/AgentPanel.tsx` into parts that take a thread id, so the Mac panel (thread from the route) and the phone thread page (thread from the URL) both use them.

## Docs to change with it

- `docs/PRODUCT.md` §7 Phone: rewrite to this design, with a checklist per tab.
- `docs/DOMAIN.md`: the "Mac asleep" demo state, messages waiting for the Mac, and the phone derivations.
- `docs/DESIGN.md`: any new `src/ui` component (likely the phone tab bar with the + button, and the phone's bottom sheet, as tall as its content).
- `docs/ROADMAP.md`:
  - A new milestone **M8b. Phone app** before M9, with the done check below.
  - Phase 2: the Electron main process hosts the data and the agent; the renderer and the phone are both clients of `CdeApi`, which becomes the shared contract.
  - Phase 4 Phone: a React Native (Expo) app redrawing the `/m` screens over the same domain, contract and hooks; reaches the Mac through an encrypted relay with pairing by QR code; push notifications when the agent needs you, a post is due or a shoot starts. Decide then whether phone edits made while the Mac is asleep are queued or refused.
- `CLAUDE.md`: under Architecture, "Phone screens hold layout only. Rules and data go through `src/domain` and hooks, so the phase 4 native app only redraws them."

## Done when (M8b)

- On the phone: a slipping piece shows in Today's "needs you", and picking one of its options there changes the piece as it does on the Mac.
- On the phone: the Fill my week proposal in Today's "needs you" opens its thread; changing a row's date there and pressing Make creates the pieces, and the Mac's board shows them with one receipt.
- A chat started on the phone from an idea shows in that idea's panel on the Mac, and the other way round.
- With the Mac asleep, a message sent from the phone shows "Waiting for your Mac", and is answered after waking it.
- An idea's notes, a script block and a caption edited on the phone show on the Mac in the other window without a reload.
- Every screen works with the seed data and with Start empty; hit targets at least 44 px; typecheck, lint and test pass; checked at 390 px wide, and the Mac screens still at 1440 × 900 and 1280 × 800.

## Left to the builder

- Exactly what "Pick up where you left off" lists.
- Which Mac components work as-is at 390 px and which need a phone layout.
- The phone tab bar's icons.
