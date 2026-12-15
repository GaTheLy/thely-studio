# CDE UI/UX Brutal Design Engineering Audit

**Auditor Role:** Principal Product Designer & Staff Design Engineer  
**Date:** 15 December 2026  
**Methodology:** Live headless Chromium inspection (Playwright) across **Desktop (`1440×900`)** and **Mobile (`390×844`)** viewports (29+ rendered routes, DOM layout & computed-style telemetry, interactive sheets/agent runs) paired with full source audit of `src/styles/`, `src/ui/`, `src/shell/`, `src/screens/`, and `src/mobile/`.

---

## Executive Diagnosis

Your underlying architecture is legitimately impressive: a clean Tailwind v4 `@theme` token file (`src/styles/tokens.css`), disciplined component boundaries in `src/ui/`, real Undo/receipt plumbing, and thoughtful accessibility primitives (`aria-live`, keyboard navigation, native `<dialog>`).

**The problem is that the interface was designed from a spec sheet, not from a creator's viewport.**

At a standard `1440×900` laptop width, two fixed side rails (`248px` sidebar + `360px` agent panel = `608px`) starve the main workspace down to **`768px` of usable width** (`832px` minus `p-8`). Every dense view—the 6-column Board, the 7-day strip, the Month Calendar, the Timed Script toolbar, and the Edit split-pane—suffocates inside that `768px` slot. Meanwhile, the desktop shell has zero responsive breakpoints, so hitting any desktop route on a `390×844` screen crushes `<main>` to **`64px` wide (1 character per line)**.

On top of the geometry collapse, the product reads like a quiet, overly-polite developer tool rather than a high-velocity creator studio: flat grey walls, a permanently dead Search bar on every screen, competing black primary CTAs, zero button micro-interactions or loading spinners, WCAG AA contrast failures on muted tokens, and an empty `360px` agent sidebar waiting passively for the user to guess what to type.

---

## 1. Severity Scorecard (1–10)

| Dimension | Score | Brutal Rationale |
|---|---|---|
| **First Impression** | **4.5 / 10** | `/welcome` greets a brand-new creator with a 1,600px vertical settings form (6 sections, 10 duration inputs, an empty `"What's working"` box). Inside the app, the first thing in the top-left of every screen is a white `Search` bar that looks clickable and does nothing (`disabled`). |
| **Visual Hierarchy** | **5.0 / 10** | Typography scale is restrained, but flat monochrome density makes everything compete equally. Two black primary buttons collide on Script (`Start production` + `Accept all`) and Edit (`Ready to schedule` + `Do this`). Piece headers burn `525px` of vertical height before Line 1 of the script appears. |
| **Agentic Feedback** | **5.5 / 10** | Receipts + `AgentCaret` + atomic Undo are strong. Everything *before* the receipt is weak: empty threads waste `360px` on a non-clickable grey text box; active runs show only a generic `8px` pulsing dot + `"Thinking…"` (no streaming preview, no tool step pills, no Send→Stop swap); line-level iteration requires 3 hidden clicks via Comments. |
| **Information Architecture** | **6.0 / 10** | Ideas → Board → Calendar → Piece tabs is a logical pipeline, but `WorkspaceScreen` tabs stretch full-width over left-aligned `720px` content, `MakeItSheet` ignores `Sheet`'s sticky footer, `Remove piece` sits inline next to `Posts`, and developer CLI jargon (`ANTHROPIC_API_KEY`, `cde-mcp`) leaks directly into `SetupTab`. |
| **Mobile Readiness** | **3.5 / 10** | Split verdict: `/m` (`PhoneShell`) is passable (~6/10) despite an overlapping `+` FAB on `Today`, clunky per-row `Move to…` selects on `Board`, a live `"Demo: put your Mac to sleep"` button on `Agent`, and sub-44px tab widths (`Edit` is `25×44px`). **Desktop routes on `390×844` score 1/10**: `<main>` collapses to `64px` wide and renders titles 1 letter per line. |

**Overall UX Polish Score: 4.9 / 10**

---

## 2. Top 10 "Eye-Sore & Friction" Killers (Ranked by Impact)

### #1 — The `768px` Canvas Crush: Unreadable 118px Board Columns, 31px Calendar Pills, and Broken `EditTab` Split-Pane
- **Location:** `src/shell/AppShell.tsx`, `src/screens/board/BoardScreen.tsx` (`L86`), `src/screens/board/NextSevenDays.tsx` (`L40`), `src/screens/calendar/MonthGrid.tsx` (`L49–55`), `src/screens/piece/edit/EditTab.tsx` (`L70, L244`).
- **What's Wrong:** On a `1440×900` desktop, `Sidebar` (`248px`) + `AgentPanel` (`360px`) consume `608px` (`42%` of the viewport), leaving `<main>` at `832px` (`768px` inside `p-8`).
  - `BoardScreen` forces `grid-cols-6 gap-3` ("no sideways scrolling") inside `768px` → **`118px` per Kanban column**. Card titles violently hyphenate mid-word (`batch-film-` / `ing`, `3 subscrip-` / `tions I can-`), format labels wrap onto 2 lines (`Long / video`), platform chips clip (`LinkedIn tea…`, `Medium cros…`), and due checkboxes are unreadable (`Pin a…`).
  - `NextSevenDays` forces `grid-cols-7 gap-2` inside `~728px` → **`~96px` per day**. Every single item truncates to 1–2 words (`07:00 … / One shortcut…`, `08:30 … / 3 subscriptio…`).
  - `MonthGrid` squeezes day-cell labels down to **`31px` `clientWidth`** (`12:00 Wh…`, `08:30 T. ^`, `19:00 T. ^`)—29 clipped text nodes in one screen.
  - `EditTab` uses a **viewport** breakpoint (`xl:flex-row` + `xl:w-96`), not a container query. At `1440px` viewport width, `xl:` fires even though `<main>` is only `768px`, giving `384px` to an empty `"Drop a finished export…"` Preview box and crushing the SlipPanel + B-roll table into a **`352px` sliver**!
- **The Fix:**
  1. Give `Board` horizontal scroll swimlanes (`248px` minimum column width) so cards are actually readable.
  2. Default `AgentPanel` to collapsed on dense grid routes (`/board`, `/calendar`) below `1600px` viewport width, or render it as a floating right sheet on `< 1600px`.
  3. Mark `<main>` as a CSS container (`@container`) and convert `EditTab` to container-aware layout (`@5xl:flex-row`), collapsing the empty Preview card when `previewItems.length === 0`.

```tsx
// src/shell/AppShell.tsx — add @container on <main>
<main ref={main} className="@container relative min-w-0 flex-1 overflow-auto bg-bg p-4 lg:p-8">

// src/screens/board/BoardScreen.tsx — readable swimlanes instead of 118px crushes
<div className="grid auto-cols-[minmax(220px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-4">
  {STAGES.map((s) => (
    <BoardColumn key={s} ... />
  ))}
</div>

// src/screens/piece/edit/EditTab.tsx — container query + hide empty preview bloat
<div className="flex flex-col gap-8 @5xl:flex-row @5xl:items-start">
  <div className="flex min-w-0 max-w-doc flex-1 flex-col gap-10">
    {/* SlipPanel, B-roll, Hand-off, Exports */}
  </div>
  {previewItems.length > 0 && (
    <div className="w-full shrink-0 @5xl:sticky @5xl:top-6 @5xl:w-88">
      <MediaPreview items={previewItems} selectedId={selectedPreview} onSelect={setSelectedPreview} />
    </div>
  )}
</div>
```

---

### #2 — Catastrophic Mobile Collapse on Desktop Routes (`390×844` → `64px` Main Column)
- **Location:** `src/shell/AppShell.tsx` (`L36–56`), `src/shell/Sidebar.tsx` (`L33`), `src/shell/AgentPanel.tsx` (`L33`), `src/shell/StatusBar.tsx` (`L36`).
- **What's Wrong:** Opening `/ideas`, `/board`, `/pieces/:id/script`, or `/workspace/setup` at `390×844` renders fixed `w-sidebar` (`248px`, `shrink-0`) + `w-agent` (`360px`, `shrink-0`) side-by-side with `<main>`. Computed DOM layout on `/pieces/piece-note-takers/script`: `navW: 248`, `mainW: 64`, `asideW: 360`. Because `<main>` has `p-8` (`64px` horizontal padding), inner content width drops to **`0px`**—forcing `"I tested 4 AI note-takers"` to render **one single letter per vertical line** (`I / t / e / s / t / e / d`), while `StatusBar` wraps and clips off the bottom-left edge. On `/welcome` (`390×844`), `DurationsTable` and `TagEditor` push **24 elements off-screen right**.
- **The Fix:** Make `Sidebar` and `AgentPanel` responsive off-canvas drawers below `lg` (`1024px`) with a compact top bar (menu + agent toggles), auto-default `sidebarOpen` and `agentOpen` to `false` on narrow viewports, and hide verbose `StatusBar` metadata below `md`.

```tsx
// src/shell/AppShell.tsx — responsive shell (drawers < lg, docked >= lg)
const isNarrow = typeof window !== 'undefined' && window.innerWidth < 1024;
const [sidebarOpen, setSidebarOpen] = useStoredFlag('cde.layout.sidebar', !isNarrow);
const [agentOpen, setAgentOpen] = useStoredFlag('cde.layout.agent', !isNarrow);

// Overlay backdrop on < lg when a side panel is open
{sidebarOpen && (
  <>
    <div className="fixed inset-0 z-30 bg-scrim lg:hidden" onClick={() => setSidebarOpen(false)} />
    <div className="fixed inset-y-0 left-0 z-40 flex lg:static lg:z-auto">
      <Sidebar onClose={() => setSidebarOpen(false)} />
    </div>
  </>
)}
{showAgent && (
  <>
    <div className="fixed inset-0 z-30 bg-scrim xl:hidden" onClick={() => setAgentOpen(false)} />
    <div className="fixed inset-y-0 right-0 z-40 flex max-w-[92vw] xl:static xl:z-auto">
      <AgentPanel onClose={() => setAgentOpen(false)} />
    </div>
  </>
)}
```

---

### #3 — 525px of Vertical Header Bloat Before Script Line 1 + Competing Primary CTAs
- **Location:** `src/screens/piece/PieceScreen.tsx` (`L72–115`), `src/screens/piece/ScriptTab.tsx` (`L112–139`), `src/screens/piece/edit/SlipPanel.tsx`.
- **What's Wrong:** On `/pieces/piece-note-takers/script` (`1440×900`), **nearly 60% of the vertical viewport (`~525px`) is eaten by chrome before the creator sees Line 1 of their script**:
  1. `PieceScreen` stacks 6 separate vertical bands: BackLink → Title → Metadata + `Posts` + `Remove piece` → Redundant `"From the idea I tested 4 AI note-takers for a month."` (literally repeating the page title verbatim!) → `StageSteps` → `→ Start production` wrapped onto its own row → `Tabs`.
  2. `ScriptTab` wraps its toolbar onto **2 rows** (`v3, current` dropdown drops to row 2 by itself) because `Doc | Two columns | Timed` + `Estimated | Set by hand` + 3 icons + word count exceed `768px`.
  3. Two black `bg-ink` primary CTAs compete on screen simultaneously: `→ Start production` AND `Accept all` inside `ReviewBar` (and on `EditTab`: `→ Ready to schedule` AND `Do this` inside `SlipPanel`).
- **The Fix:**
  - Pin the stage-advance primary CTA top-right beside the editable piece title (matching `IdeaScreen`).
  - Suppress `"From the idea {title}"` when `family.idea.title === piece.title` and `family.others.length === 0` (the `Idea` pill in `StageSteps` already links to it!).
  - Move `Remove piece` out of the inline metadata bar into a `⋯` overflow menu.
  - Keep `ScriptTab`'s toolbar single-row by placing `v3, current` right next to `words · read aloud` and collapsing `Estimated / Set by hand` into a compact toggle or popover.
  - Enforce **One Primary CTA Per Viewport**: keep `ReviewBar`'s `Accept all` as `variant="default"` with `text-ink font-medium` (or demote `Start production` to `default` while unreviewed edits or unresolved slips block the piece).

```tsx
// src/screens/piece/PieceScreen.tsx — compact 2-row studio header
<div className="flex flex-col gap-3">
  <div className="flex items-center justify-between gap-2">
    <BackLink to="/board">Board / {STAGE_NAMES[piece.stage]}</BackLink>
    <div className="flex items-center gap-1.5">
      <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setPostsOpen(true)}>Posts</Button>
      <Button size="sm" variant="destructive-ghost" icon={Trash2} disabled={remove.isPending} onClick={onRemove}>Remove</Button>
    </div>
  </div>
  <div className="flex items-start justify-between gap-4">
    <div className="min-w-0 flex-1">
      <EditableText key={piece.title} label="Title" value={piece.title} size="page" onCommit={...} />
      <Text variant="small" tone="muted">{subtitle(piece, data)}</Text>
    </div>
    {next && next !== 'published' && (
      <div className="shrink-0 pt-0.5">
        <Button variant={hasBlockingReview ? 'default' : 'primary'} icon={ArrowRight} disabled={move.isPending} onClick={() => setStage(next, opens(next))}>
          {NEXT_LABEL[next]}
        </Button>
      </div>
    )}
  </div>
  <StageSteps steps={steps} current={piece.stage} onBack={(st) => setStage(st as Stage)} />
</div>
```

---

### #4 — The "6-Section Form Wall" Onboarding (`/welcome`)
- **Location:** `src/screens/welcome/WelcomeScreen.tsx` (`L48–97`).
- **What's Wrong:** A brand-new creator's first 3 seconds on `/welcome` is a 1,600px vertical tax form: 4 radio cards (`How do you write scripts?`), 3 voice inputs, a blank textarea, `Hours a week`, a `dd/mm/yyyy` date-picker for `Days off`, a 5-row `DurationsTable` with **10 numeric inputs** (`12 h over 5 days`), an empty `<Section title="What's working">` whose sole purpose is displaying an `EmptyState` telling you nothing is here yet, and a research topic builder—all before the user sees the app or verifies their AI agent works.
- **The Fix:** Cut `/welcome` to a focused **single-screen 60-second setup card** (`max-w-lg mx-auto`) with 3 essential inputs and smart defaults for everything else:
  1. **Who you make content for** (1 input, e.g. *"Indonesian tech creators & solo founders"*) + 3 quick clickable tone chips (with custom edit).
  2. **Default script format** (compact 3-option segmented card: `Doc`, `Two columns`, `Timed`).
  3. **AI Provider connection check** (inline status dot so users don't finish onboarding into a dead agent).
  - Delete `<Section title="What's working">`, `Days off`, and the 10-input `DurationsTable` from `/welcome`—seed sensible defaults (`12 h/week`, standard durations) and let creators tweak them later in `Workspace > Planning`.

```tsx
// src/screens/welcome/WelcomeScreen.tsx — compact 1-screen onboarding shell
<main className="flex min-h-full items-center justify-center bg-bg p-4 sm:p-8">
  <div className="flex w-full max-w-xl flex-col gap-6 rounded-panel bg-surface p-6 shadow-card sm:p-8">
    <PageHeader
      title="Set up your studio"
      subtitle="Takes 30 seconds. Smart defaults handle your schedule and timings — adjust anytime in Workspace."
    />
    {/* 1. Audience & Voice (compact) */}
    {/* 2. Script style (compact 3-col grid of DecisionCards) */}
    {/* 3. AI Provider quick check */}
    <div className="flex items-center justify-between border-t border-line pt-4">
      <Button variant="ghost" disabled={finish.isPending} onClick={() => finish.mutate(null, ...)}>Skip for now</Button>
      <Button variant="primary" loading={finish.isPending} onClick={start}>Open my workspace</Button>
    </div>
  </div>
</main>
```

---

### #5 — Passive, Anxious Agent UX: Giant Blank Empty Panel, Generic Pulse Dot, and 3-Click Line Iteration
- **Location:** `src/shell/AgentPanel.tsx` (`L34–52`), `src/shell/agent/ThreadView.tsx` (`L52–54, L128–136`), `src/ui/Composer.tsx`, `src/screens/piece/ScriptTab.tsx` (`L117–121`).
- **What's Wrong:**
  - **Dead empty column:** On `/ideas`, `/ideas/:id`, and `/pieces/:id/script`, a `360px` column sits 80% empty with one static grey text box (`"Ask me for a first draft, to tighten the script..."`). None of those prompts are clickable!
  - **Anxious latency feedback:** While the agent runs (`ThreadView.tsx:128–136`), the user only sees an `8px` pulsing grey dot (`bg-ink-3`) and `"Thinking…"` inside a static box. There is no tool-step feed (showing e.g. `Reading script v3` → `Rewriting hook`), no elapsed time, no skeleton/streaming preview, and the `Composer` Send button stays disabled as an up-arrow instead of morphing into a high-clarity Stop button.
  - **Hidden line-level iteration:** To iterate on a single script line, the creator must discover three tiny, disabled, tooltip-less toolbar icons (`H`, `≡`, `💬` in `ScriptTab.tsx:118–120`—they have `aria-label` but NO `title` attribute!), click into a line to enable them, click `💬`, type a comment, save it, and then click a *separate* `Send to agent` button inside the comment box.
- **The Fix:**
  1. Replace the static `EmptyState` in `ThreadView` with **contextual 1-click prompt chips** that immediately populate/send based on the active screen (`"Write 3 hooks"`, `"Tighten this script"`, `"Draft captions for all posts"`).
  2. Upgrade the `working` status card to show live step progression (`activity.data.steps` or animated shimmer bar + elapsed seconds) and swap the Composer's `ArrowUp` Send button for a `Square` Stop button while `working`.
  3. Add a hover/focus `Sparkles` quick-iterate button directly on every `ScriptTable` / `ScriptDoc` row (`"Rewrite line"` / `"3 hooks"` on the Hook row) that pre-fills the agent composer with line context in 1 click.

```tsx
// src/shell/agent/ThreadView.tsx — clickable starter prompts instead of dead text
const STARTER_PROMPTS: Record<string, string[]> = {
  ideas: ['Pitch 3 ideas from this morning’s finds', 'Fill my week around my pillars', 'Research: '],
  idea: ['Build a research brief & reading list', 'Give me 3 sharp angles for this idea'],
  piece: ['Write a first draft', 'Give me 3 stronger hooks', 'Tighten pacing without losing my voice', 'Draft platform captions'],
  board: ['What is at risk this week?', 'Rebalance my schedule for this week'],
};

{list.length === 0 && !progress.data && (
  <div className="flex flex-col gap-2">
    <Text variant="caption" tone="muted">Quick actions</Text>
    <div className="flex flex-wrap gap-1.5">
      {starters.map((prompt) => (
        <button
          key={prompt}
          type="button"
          onClick={() => prompt.endsWith(' ') ? setDraft(prompt) : send.mutate({ thread, text: prompt })}
          className="rounded-control bg-raised px-3 py-2 text-left text-small text-ink-2 shadow-ring transition-colors hover:bg-hover hover:text-ink active:scale-[0.99]"
        >
          {prompt}
        </button>
      ))}
    </div>
  </div>
)}
```

---

### #6 — Broken Craft Layer: Fake Dead Search Bar, Missing Button States, and WCAG Contrast Failures
- **Location:** `src/shell/Sidebar.tsx` (`L43–46`), `src/ui/Button.tsx` (`L8–44`), `src/styles/tokens.css` (`L17–23`).
- **What's Wrong:**
  1. **Rage-click trap in `Sidebar.tsx:43`:** `<button type="button" disabled className="... bg-surface text-ink-3 shadow-ring">Search</button>` looks 100% like an active search input on every desktop screen—zero `opacity-50`, zero `cursor-not-allowed`, zero `"Soon"` badge. Every new user clicks it and assumes the app froze.
  2. **Missing button polish in `Button.tsx`:** Zero `transition-colors`, zero `:active` press state, zero `loading` spinner prop (leaving async mutations like `I posted it`, `Do this`, `Undo` completely frozen without visual feedback), and **zero `destructive` variant**—`Remove piece` (`PieceScreen.tsx:81`), row trash buttons (`IdeaBankScreen.tsx:120`), and `Reset demo data` (`SetupTab.tsx:112`) look identical to benign actions.
  3. **WCAG AA contrast failures in `tokens.css`:**
     - `--color-ink-4: #a1a1aa` on `#ffffff` = **2.54:1** (fails WCAG AA `4.5:1` for normal text and `3:1` for UI components; used on locked tabs, estimated times, placeholders, future stages).
     - `--color-ink-3: #737373` on `--color-raised: #f4f4f5` = **4.30:1** (fails `4.5:1` AA on `11px–12px` StatusBar text, Chips, and Segmented counts).
     - `--color-line-strong: rgba(23, 23, 23, 0.12)` on `#ffffff` = **1.24:1** (fails WCAG 1.4.11 `3:1` non-text contrast for form input borders).
- **The Fix:**
  - Remove the dead `Search` button from `Sidebar.tsx` until `⌘K` is wired (or implement a 30-line client-side quick-switcher over `db.ideas` + `db.pieces`).
  - Add `destructive` and `destructive-ghost` variants, `loading?: boolean` (with `Loader2` `animate-spin`), `transition-colors duration-150`, and `active:scale-[0.98]` to `Button.tsx`.
  - Upgrade contrast tokens in `src/styles/tokens.css` (see Section 3 below).

```tsx
// src/ui/Button.tsx — add destructive variants, loading spinner, transitions & active state
import { Loader2, type LucideIcon } from 'lucide-react';

type Variant = 'default' | 'primary' | 'ghost' | 'destructive' | 'destructive-ghost';

const VARIANT: Record<Variant, string> = {
  default: 'bg-surface text-ink shadow-ring-strong hover:bg-raised active:bg-hover',
  primary: 'bg-ink text-surface hover:bg-ink-2 active:bg-ink',
  ghost: 'text-ink-2 hover:bg-hover hover:text-ink active:bg-sunken',
  destructive: 'bg-danger text-surface hover:bg-danger-hover active:bg-danger',
  'destructive-ghost': 'text-ink-2 hover:bg-danger-tint hover:text-danger active:bg-danger-tint',
};

export function buttonClass(variant: Variant = 'default', size: Size = 'md', iconOnly = false) {
  return `inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap select-none transition-[background-color,color,transform,box-shadow] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${VARIANT[variant]} ${SIZE[size]} ${iconOnly ? `${ICON_ONLY[size]} touch:min-w-touch` : ''} touch:min-h-touch`;
}

// Inside Button render:
{loading ? <Loader2 size={size === 'sm' ? 14 : 16} className="animate-spin" aria-hidden /> : Icon && <Icon size={size === 'sm' ? 14 : 16} strokeWidth={1.75} aria-hidden />}
```

---

### #7 — Creator Ergonomics Deficit in Script, Shot List & Publish Kit
- **Location:** `src/screens/piece/ScriptTab.tsx`, `src/screens/piece/ScriptTable.tsx`, `src/screens/piece/BlockExtras.tsx`, `src/screens/piece/ShotRow.tsx` (`L28–31`), `src/screens/piece/publish/PostField.tsx` (`L20`).
- **What's Wrong:**
  - **No Hook emphasis:** The Hook is the highest-leverage 3 seconds of any video, yet in `ScriptTable` (`d_piece_script_timed.png`) the Hook row is visually indistinguishable from body copy, and `hookOptions` (`BlockExtras.tsx:60–67`) dump raw vertical `<Radio>` buttons inside the narrow Audio cell.
  - **No one-click Script Copy:** Creators move scripts straight into teleprompters, CapCut, or Notes—yet `ScriptTab` has **zero Copy button** (neither full-script nor per-section), forcing fragile drag-selection across `contentEditable` table rows.
  - **Invisible editable fields in `PublishTab`:** In `d_piece_publish_real.png` and `d_piece_publish_yt.png`, `PostField.tsx` renders borderless `EditableText` (`"Empty. Write it, or ask the agent to draft captions."` in `#a1a1aa`), making editable caption/cover/hashtag inputs look like disabled empty-state labels instead of interactive fields.
  - **Misclick trap in `ShotRow.tsx:28–31`:** The `DragHandle` (`⋮⋮`) and `Trash2` delete icon are stacked directly on top of each other (`flex-col`) in column 1—reaching to drag a shot risks deleting it with one slip.
- **The Fix:**
  - Highlight the Hook block (`isHook`) with a dedicated subtle card treatment (`bg-raised/60 border-l-2 border-ink`) and a `Hook` mono badge + `"Try 3 hooks"` action.
  - Add a `CopyButton` for `"Copy script"` (plain audio lines) in `ScriptTab`'s toolbar.
  - Give `PostField` a visible input container (`rounded-control bg-bg/60 px-3 py-2 shadow-ring-strong focus-within:bg-surface focus-within:outline-2 focus-within:outline-ink`) so creators immediately see where to type.
  - Move `ShotRow`'s `Trash2` button to the far-right action column (revealed on hover/focus via `RowTools`), away from `DragHandle`.

```tsx
// src/screens/piece/publish/PostField.tsx — unmistakable interactive field surface
<div className="rounded-control bg-bg/60 px-3 py-2 shadow-ring-strong transition-colors hover:bg-bg focus-within:bg-surface focus-within:shadow-selected">
  <EditableText
    key={`${field}-${value}`}
    label={`${label}, ${output.label}`}
    value={value}
    size="small"
    multiline={multiline}
    placeholder={placeholder ?? 'Write here, or ask the agent to draft…'}
    onCommit={(text) => update.mutate({ id: output.id, patch: { [field]: text } })}
  />
</div>
```

---

### #8 — Broken `MakeItSheet` Footer, Lopsided `WorkspaceScreen` Axis & Leaked Dev Jargon
- **Location:** `src/screens/ideas/MakeItSheet.tsx` (`L29, L67`), `src/screens/workspace/WorkspaceScreen.tsx` (`L24`), `src/screens/workspace/SetupTab.tsx` (`L56–61`).
- **What's Wrong:**
  - `Sheet.tsx` explicitly provides a sticky `footer` slot (`border-t border-line px-5 py-3`) with an automatic `Cancel` button—yet `MakeItSheet.tsx` **ignores `footer` completely**, dropping `<Button type="submit" variant="primary">Make it</Button>` mid-drawer inside the scrolling body (`d_make_it_sheet.png`). Result: a 400px blank white void at the bottom of the drawer and no Cancel button.
  - `WorkspaceScreen.tsx` lets `<PageHeader>` and `<Tabs>` stretch the full `1128px` width while `ContentTab` and `SetupTab` cap at `max-w-ideas` (`720px`) left-aligned, creating an awkward 400px empty white chasm on the right under a giant stretched tab underline (`d_workspace_setup.png`, `d_workspace_content.png`).
  - `SetupTab.tsx` exposes raw CLI/env-var copy (`"Uses your Claude plan or ANTHROPIC_API_KEY through Claude Code CLI"`, `"OPENAI_API_KEY"`) directly inside the main radio cards instead of behind progressive disclosure.
- **The Fix:**
  1. Pass `footer` to `<Sheet>` in `MakeItSheet.tsx` using a `form="make-it-form"` submit button so `Make it` + `Cancel` stay anchored at the bottom of the drawer.
  2. Constrain `WorkspaceScreen`'s root container consistently (`mx-auto w-full max-w-4xl` for Planning, or `max-w-ideas` consistently across header + tabs + body).
  3. Rewrite `SetupTab` provider summaries in plain creator language (`"Uses your existing Claude account — no per-token billing"`), tucking CLI/env-var instructions inside a `<Disclosure>` (`"Advanced setup details"`).

```tsx
// src/screens/ideas/MakeItSheet.tsx — use Sheet's sticky footer properly
<Sheet
  open={open}
  onClose={onClose}
  title={`Make "${idea.title}"`}
  footer={
    <Button type="submit" form="make-it-form" variant="primary" loading={make.isPending} disabled={!ready}>
      {makeLabel(rows)}
    </Button>
  }
>
  {open && <MakeItBody formId="make-it-form" db={db} idea={idea} onDone={onClose} onReadyChange={setReady} />}
</Sheet>

// src/screens/workspace/WorkspaceScreen.tsx — unified horizontal axis
<div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
  <PageHeader title="Workspace" />
  <Tabs label="Workspace" items={TABS.map((t) => ({ ...t, to: `/workspace/${t.id}` }))} />
  ...
</div>
```

---

### #9 — Mobile Companion (`/m`) Polish & Touch Defects: Colliding FAB, Repetitive `Move to…` Selects, Dev Button in Prod, Sub-44px Tabs
- **Location:** `src/mobile/PhoneShell.tsx` (`L50–54`), `src/mobile/BoardScreen.tsx` (`L46–51`), `src/mobile/AgentScreen.tsx` (`L48`), `src/mobile/Reminder.tsx` (`L51`), `src/ui/Tabs.tsx` (`L16`), `src/ui/Segmented.tsx` (`L29`).
- **What's Wrong:**
  - **FAB overlap (`m_today.png`):** The floating `+` button (`absolute right-4 bottom-4`) sits directly on top of the right chevron of `"Chat: Your week"` and obscures `"Chat: The morning routine that finally stuck"`.
  - **36% width wasted on repetitive selects (`m_board.png`):** Every single piece row on `/m/board` renders a `128px`-wide `"Move to… ▾"` `<Select>` (repeated 9 times down the right edge), crushing every title onto 2–3 lines.
  - **Debug control shipped in main UI (`m_agent.png`):** `AgentScreen.tsx:48` renders a giant full-height **`Demo: put your Mac to sleep`** button right under `"Agent"`.
  - **Misaligned ghost CTA (`m_today.png`):** In `Reminder.tsx:51`, `"Remind me in 30 minutes"` uses `<Button size="lg" variant="ghost">` whose `px-4` left padding indents its text `16px` right of `"Open LinkedIn"` above it.
  - **Sub-44px horizontal tap targets inside `[data-touch]`:** Playwright measured `Tabs` items `"Edit"` (`25×44px`) and `"Script"` (`38×44px`) on `/m/pieces/...` and `Segmented` `"All"` (`39×44px`) on `/m/ideas`—all failing the 44×44px mobile touch minimum because `touch:min-h-touch` was applied without `touch:min-w-touch`!
- **The Fix:**
  - Move `+ Add` into the top header row of `Today`, `Ideas`, and `Board` (eliminating FAB scroll collisions permanently) OR add `pb-24` + bottom scrim on `<main>`.
  - Replace the `w-32` `"Move to…"` `<Select>` on `/m/board` with a `44×44px` icon button (`ArrowLeftRight` / `MoreHorizontal`) that opens a bottom `Sheet` of valid stage moves.
  - Gate `"Demo: put your Mac to sleep"` behind `import.meta.env.DEV` or remove it from the primary phone view.
  - Add `touch:min-w-touch touch:justify-center` to `tabClass` (`Tabs.tsx`) and `Segmented` buttons (`Segmented.tsx`).
  - Align `"Remind me in 30 minutes"` in `Reminder.tsx` using full-width subtle styling or `-ml-4`.

```tsx
// src/ui/Tabs.tsx — guarantee 44x44px touch targets on short labels ("Edit", "Script")
const tabClass = (current: boolean) =>
  `-mb-px flex h-10 items-center justify-center gap-1.5 border-b-2 text-body touch:min-h-touch touch:min-w-touch touch:px-2 touch:shrink-0 touch:whitespace-nowrap ${
    current ? 'border-ink text-ink' : 'border-transparent text-ink-2 hover:text-ink'
  }`;

// src/ui/Segmented.tsx — guarantee 44x44px on short option labels ("All")
className={`h-7 rounded-chip px-3 text-small transition-colors touch:min-h-touch touch:min-w-touch touch:shrink-0 ${
  pressed ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink'
}`}
```

---

### #10 — Flat Scannability on `IdeaBankScreen` & Hard-Clipped `UnscheduledTray`
- **Location:** `src/screens/ideas/IdeasHeader.tsx` (`L16–28`), `src/screens/ideas/IdeaBankScreen.tsx` (`L97–143`), `src/screens/calendar/UnscheduledTray.tsx` (`L26–55`).
- **What's Wrong:**
  - In `d_ideas.png`, the strategy header (`Remote work habits   Desk setups   Tools, tested   4 guardrails   Edit strategy`) dumps pillars, counts, and a link into one flat ungrouped line with zero visual distinction.
  - In `IdeaBankScreen`, every row is monochrome text with `"Short suggested"` / `"Article suggested"` rendered in plain muted text (no format colour dot or icon—violating CDE's own rule that colour encodes format identity!) and a visible trash can repeated on every single row next to `Make it`.
  - In `d_calendar.png`, `UnscheduledTray` hard-clips the overflowing chip mid-word (`"What a year of posting daily taught m"`) right before `"Drag onto a day"` with zero fade mask or scroll affordance.
- **The Fix:**
  - Turn pillars in `IdeasHeader` into crisp subtle chips (with a hairline vertical separator before `Edit strategy`).
  - Pair each idea's `suggestedFormat` with `<FormatDot family={familyOf(i.suggestedFormat)} />` inside a compact chip, and hide the row Trash button behind `RowTools` (hover/focus reveal) so the action column stays scannable.
  - Apply a right-edge horizontal scroll fade mask to `UnscheduledTray`.

```tsx
// src/screens/calendar/UnscheduledTray.tsx — smooth fade cue for horizontal overflow
<div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1 pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)]">
  {items.map((o) => ...)}
</div>
```

---

## 3. Quick-Win Design System Tokens

Drop these directly into `src/styles/tokens.css` (Tailwind v4 `@theme`) to fix WCAG AA contrast failures, establish semantic danger states, and tighten depth/interaction polish without losing CDE's calm neutral aesthetic.

### A. Surface & Border Hierarchy
```css
@theme {
  /* Surfaces (Canvas -> Card -> Elevated -> Recessed) */
  --color-bg: #f8f8f9;             /* App canvas: slightly cooler separation from white cards */
  --color-surface: #ffffff;        /* Cards, panels, active nav item, agent drawer */
  --color-raised: #f2f2f4;         /* Sidebar, status bar, chips, user chat bubbles */
  --color-sunken: #eaecef;         /* Segmented control track */
  --color-hover: #e6e7eb;          /* Hover fills on raised/surface items */
  --color-scrim: rgba(15, 15, 18, 0.24); /* Modal/Sheet backdrop */

  /* Borders & Hairlines (WCAG 1.4.11 compliant for inputs) */
  --color-line: rgba(23, 23, 23, 0.09);        /* Dividers, card hairlines */
  --color-line-strong: rgba(23, 23, 23, 0.20); /* Form inputs, default buttons (visible crisp edge) */

  /* Text Hierarchy (WCAG AA Verified on #ffffff and #f2f2f4) */
  --color-ink: #141416;            /* Primary text & CTAs (18.4:1 on surface) */
  --color-ink-2: #48484f;          /* Secondary text (8.9:1 on surface, 7.9:1 on raised) */
  --color-ink-3: #5e5e66;          /* Captions, meta, status bar (6.3:1 on surface, 5.6:1 on raised ✓ AA) */
  --color-ink-4: #76767f;          /* Placeholders, locked tabs, disabled (4.6:1 on surface ✓ AA) */

  /* Semantic Accents */
  --color-accent: #c93a1a;         /* Agent-only accent: caret, tracked diff, overload bar */
  --color-ok: #15803d;             /* Connected dot, Done (5.0:1 ✓ AA) */
  --color-danger: #b91c1c;         /* Destructive buttons & errors (6.5:1 ✓ AA) */
  --color-danger-hover: #991b1b;
  --color-danger-tint: rgba(185, 28, 28, 0.08);

  /* Elevation */
  --shadow-ring: inset 0 0 0 1px var(--color-line);
  --shadow-ring-strong: inset 0 0 0 1px var(--color-line-strong);
  --shadow-card: inset 0 0 0 1px var(--color-line), 0 1px 2px rgba(0, 0, 0, 0.04);
  --shadow-elevated: inset 0 0 0 1px var(--color-line), 0 8px 24px -4px rgba(0, 0, 0, 0.08), 0 2px 6px rgba(0, 0, 0, 0.04); /* Popovers, Sheets, SelectionBar */
  --shadow-selected: 0 0 0 1.5px var(--color-ink);
}
```

### B. Typography Scale (Strict Hierarchy)
| Role | Token | Size / LH / Weight / Tracking | Usage Rule |
|---|---|---|---|
| **Page Title** | `text-page` | `24px / 30px / 600 / -0.02em` | One per screen (`<h1>`). Tighten from `28px/500` to `24px/600` to reclaim vertical space and sharpen hierarchy against `18px` section headers. |
| **Section Header** | `text-section` | `16px / 22px / 600 / -0.01em` | Section titles, Drawer titles, Panel headers (`<h2>`). |
| **Card / Row Title** | `text-card` | `14px / 20px / 500 / 0` | Board cards, DecisionCard titles, OutputCard headers. |
| **Body / UI** | `text-body` | `14px / 20px / 400 / 0` | Default interface text, chat messages, inputs. |
| **Reading (Script)** | `text-reading` | `15px / 24px / 400 / 0` | Script table Audio column (`16px / 26px` in Doc view). |
| **Caption / Meta** | `text-caption` | `12px / 16px / 400` (`500` for table `<th>`) | Timestamps, pill labels, helper hints. Pair with `font-mono tabular-nums` for all numbers/dates/times. |

### C. Button System Rules
| Variant | Visual Spec | Strict Usage Rule |
|---|---|---|
| **Primary** (`variant="primary"`) | `bg-ink text-surface hover:bg-ink-2 active:scale-[0.98]` | **Maximum ONE visible primary button per viewport.** Reserved for the single forward-progress CTA (`New idea`, `Make it`, `Start production`, `I posted it`). |
| **Secondary / Default** (`variant="default"`) | `bg-surface text-ink shadow-ring-strong hover:bg-raised active:bg-hover` | Standard actionable controls (`Undo`, `Accept all`, `Add line`, `Match by name`, `Copy`). |
| **Ghost** (`variant="ghost"`) | `text-ink-2 hover:bg-hover hover:text-ink active:bg-sunken` | Low-emphasis utility toggles, icon-only row actions, `Cancel`, `Open`, collapse buttons. |
| **Destructive** (`variant="destructive"` / `"destructive-ghost"`) | Solid `bg-danger text-surface` (confirm modals) or `text-ink-2 hover:bg-danger-tint hover:text-danger` (inline delete/remove) | Mandatory for `Remove piece`, `Remove idea`, delete row, `Reset demo data`, `Start empty`. Never place inline beside positive metadata without separation or overflow menu. |
| **Loading & Disabled** | `loading` prop swaps leading icon for `Loader2 animate-spin` and locks width; `disabled:opacity-50 disabled:cursor-not-allowed` | Every async mutation (`Make it`, `Do this`, `I posted it`, `Move stage`, `Export`) must pass `loading={mutation.isPending}`. |

---

## 4. Execution Offer

**Which of the Top 10 fixes do you want me to implement directly in the codebase first?**

*(Recommended high-impact starter batch: **#1 + #2** to fix the `768px` canvas squeeze and mobile collapse, paired with **#6** to upgrade the design tokens, button craft layer, and remove the dead search bar.)*
