# CDE design system

Calm, dense and quiet. It should feel like a well-made tool: neutral greys, one accent that only ever means "the agent did this", and colour for format identity only. Each token below is defined once, in the Tailwind v4 `@theme` block in `src/styles/tokens.css` (there is no `tailwind.config`). Each becomes a CSS variable and a utility: colour `ink-3` is `text-ink-3` / `bg-ink-3` / `ring-ink-3`. Screens only use the token names.

## Colour tokens

| Token | Value | Use |
|---|---|---|
| `bg` | `#fafafa` | app background and the main canvas behind cards |
| `surface` | `#ffffff` | cards, panels, the agent panel, the month grid |
| `raised` | `#f4f4f5` | sidebar, status bar, chips, user chat bubbles, subtle fills |
| `sunken` | `#f0f0f1` | segmented control track |
| `hover` | `#ebebed` | nav hover |
| `line` | `rgba(23,23,23,.08)` | hairlines and card rings (drawn as inset box-shadow, not borders) |
| `line-strong` | `rgba(23,23,23,.12)` | inputs |
| `scrim` | `rgba(23,23,23,.16)` | the backdrop behind a `Sheet` |
| `ink` | `#171717` | text, primary buttons, focus ring |
| `ink-2` | `#525252` | secondary text |
| `ink-3` | `#737373` | captions, meta |
| `ink-4` | `#a1a1aa` | placeholders, estimated times, disabled |
| `ok` | `#16a34a` | connected dot, "Done" |
| `accent` | `#C93A1A` | agent changes and suggestions only: caret mark, tracked-change underline and strike, over-capacity meter |
| `video` / `video-tint` | `#2D4FB8` / `rgba(45,79,184,.08)` | long video and shorts |
| `article` / `article-text` / `article-tint` | `#2E7D62` / `#2A7259` / `rgba(46,125,98,.09)` | articles |
| `photo` / `photo-text` / `photo-tint` | `#B0711C` / `#8A5715` / `rgba(176,113,28,.1)` | photos and carousels |

Text on tints uses the `-text` variant, for contrast. Never invent a new colour; if something seems to need one, it probably needs hierarchy instead.

## Type

- Geist for everything. Geist Mono for times, dates, counts, file names, tool names, keyboard hints. Mono always uses tabular numbers.
- Scale (size / line height / weight), as utilities `text-page`, `text-section`, `text-card`, `text-body`, `text-reading`, `text-reading-lg`, `text-small`, `text-caption`, `text-micro` (mono meta is `font-mono text-caption`):
  - Page title 28/32/500, letter-spacing −0.01em
  - Section title 18/24/500
  - Card title 15/20/500
  - Body 14/20/400
  - Reading text (script, article) 15/24 in tables, 17/28 on doc pages
  - Small 13/20; caption 12/16; mono meta 12/16; micro mono 11/16
- Sentence case for every label, button and heading. No all-caps, no tracking tricks.

## Space, shape, depth

- 4 px grid. Common steps: 4, 8, 12, 16, 20, 24, 32.
- Radii: `rounded-tag` 4 (doc page, tags in mono), `rounded-chip` 6 (small buttons, chips), `rounded-control` 8 (buttons, inputs), `rounded-card` 12 (cards, list groups), `rounded-panel` 16 (panels, trays), `rounded-full`.
- Cards: `shadow-card`, which is a `line` ring plus `0 1px 2px rgba(0,0,0,.04)`. Plain hairline ring: `shadow-ring` (`shadow-ring-strong` for inputs). No other shadows exist.
- Layout separators (sidebar edge, agent panel edge, status bar top) are a 1 px `border-line`. Rings around cards and controls stay inset shadows.
- Selection: `shadow-selected`, a 1.5 px `ink` ring. Focus: a 2 px `ink` outline, offset 2 (set globally on `:focus-visible`).

## Layout

- Sidebar 248 px (`w-sidebar`), `raised`: a logo mark (the up chevron, white on `ink`), CDE and the studio name on one row, search (disabled until search is built, so no shortcut is shown), then nav rows; the current row is `surface` with a `line` ring. Agent panel 360 px (`w-agent`), `surface`, with a left hairline. Status bar 28 px (`h-statusbar`), `raised`, mono 12, pinned to the bottom of the window. Phone routes 390 px (`w-phone`).
- Touch targets on the phone: the phone shell sets `data-touch` on its root, so everything inside (pages, sheets, toasts) is in touch mode. There, every interactive primitive is at least 44 px (`--spacing-touch`): `Button` of any size (icon-only is 44 wide too), `Segmented`, `Input`, `Select`, `DateField`, `Checkbox`, `Radio`, `Toggle`, `TagInput`'s box and options, `LinkField`, `OutLink`, `EditableText` lines and `Tabs` grow to `min-h-touch` (tabs also stop wrapping and the row grows to fit them, underline included, so it scrolls sideways inside an `overflow-x-auto` wrapper). A × on a `Chip` or a `TagInput` tag keeps its look and takes taps from a 44 px area around it (the `tap` utility in `tokens.css`). Write phone-only styles with the `touch:` variant; outside `data-touch` it does nothing, so the Mac is unchanged. Hover-only controls show all the time under `touch:` (a research line's "Add link"). Toasts sit inside the phone column, just above the tab bar.
- The phone frame (`src/mobile/PhoneShell.tsx`): a `w-phone` column on `surface`, centred on `bg`, with a `shadow-ring`; pages scroll inside it with 16 px padding. Bottom tabs (Today, Ideas, Board, Calendar, Agent): a 20 px icon over a caption label, `ink` when current, `ink-3` otherwise, above a 1 px `border-line`. The + is an icon-only primary `Button size="lg"` ("Add") 16 px from the bottom right of the page, on Today, Ideas and Board only. Phone rows that open something (an idea, a piece, a thread) are whole-row links at least 44 px tall with a chevron. Sheets on the phone rise from the bottom by themselves (see `Sheet`).
- Both side panels can be hidden: a close button in the sidebar's logo row and in the agent panel's header, and a small "Show" button in that top corner of the page to bring it back. The choice is remembered per viewer (localStorage), and it changes nothing else: receipts stay in the change log and carets stay on the things they mark.
- Main content padding 32. Reading columns: Ideas max 720 (`max-w-ideas`), doc page max 680 (`max-w-doc`).
- **Page layout.** A screen's root is a column with `gap-6` between its header and sections; a `Section` keeps `gap-4` inside. The Ideas list, Finds, an idea page, Workspace and Welcome sit in `max-w-ideas`. Piece tabs made of prose or forms (Research, Edit, Publish kit, Results) sit in `max-w-doc`; tabs that are tables or grids (Script in Two columns or Timed, Shot list, Photos) and the Board and Calendar use the full width. A detail page starts with a `PageHeader` whose `back` is a `BackLink` ("‹ Board", "‹ Ideas").
- Spacing is Tailwind's 4 px multiplier: `p-1` is 4 px, `p-8` is 32 px.
- Nav rows 36 px high (`h-9`, the same as a button). Buttons 36 px (small 28 px). Phone hit targets at least 44 px.

## Components (`src/ui`)

Build these first. Screens use nothing else. Import them from `src/ui` (one barrel). Every component, in every state, is on the `/kit` page; add new ones there too.

**What screens may write themselves:** layout only (`flex`, `grid`, `gap-*`, `p-*`, `w-*`, `max-w-*`, `items-*`). Colour, type, radius and shadow always come from a component.

- `Text` (`variant`: page, section, card, body, reading, reading-lg, small, caption, micro; `tone`: default, secondary, muted, faint; `mono`; `as`). All screen text goes through it.
- `PageHeader` (title, a `meta` count in mono beside it ("11 pieces · 23 posts"), a small muted subtitle under it, actions on the right, and `back` above it for a detail page) and `Section` (section title plus content).
- `TextLink` (the one inline link style: ink, underline on hover; `to` for the app, `href` for outside pages, which open in a new tab), `BackLink` ("‹ Board", small and muted, the way back from a detail page) and `Disclosure` (every show / hide toggle: a small ghost button with a chevron that turns, `aria-expanded`).

- `Button` (default, primary, ghost; sizes lg, md and sm; lg is the phone's 44 px tap target; icon-only needs `aria-label`). `LinkButton` uses the same styles on a router link; `ExternalButton` on a link that opens another site or app in a new tab ("Open Instagram").
- `Segmented` (pressed state: a white segment with a ring, on a `sunken` track; 44 px tall on the phone).
- `Tabs` (underline: 2 px `ink` under the current tab; a count in mono `ink-3` after the label; a `locked` page tab is `ink-4` with a lock and says when it opens). Two modes: with `to` on every item they are links (piece and workspace tabs are URLs); otherwise an ARIA tablist with arrow keys, Home and End. Button tabs that switch an area take `panel` (an id) and wrap that area in `TabPanel` with the same id, so screen readers tie each tab to what it shows.
- `Chip` (platform or output label: 20 px high, `raised`, 12 px `ink-2`; long labels end in … and show in full on hover; `onRemove` adds a small × for removable tags like days off, sources and words to avoid) and `TrayChip` (an outlined white pill with a format dot; an unscheduled post you can drag).
- `FormatDot`, `FormatIcon`, `FormatTint` (a family-coloured dot, a format icon, or a tinted container). `FormatIcon` is `ink-3` next to its format name; `coloured` tints it. `FormatTint outlined` is a work block (white with a family ring); `FormatTint dense` is the short version for the Next 7 days strip; `family="neutral"` is B-roll and export deadlines.
- `FormatMarker` (the mark that starts a calendar item: a filled dot for a post, a hollow one for work) and `FormatLegend` (Video, Article, Photo dots, plus an optional note on filled vs outline).
- `Card`, `Panel`, `ListGroup` (rows separated by inset hairlines). `Card compact` (12 px padding) is the board card.
- `Field`, `Input`, `Textarea`, `Select`, `Checkbox`, `Radio`, `Toggle` (all labelled).
- `Table` (hairline rows, 12 px `ink-3` headers, editable cells via `EditableText`; `cols` fixes column widths so long text wraps instead of moving columns; `Tr selected` is `raised`).
- `EditableText` (contentEditable, plain text only; sizes from caption up to `page` for editable titles; `tone` muted for secondary text; hover shows a `bg` fill; focus shows a 2 px `rgba(23,23,23,.14)` ring; calls `onCommit` on blur or Enter). `onEnterAtEnd` makes Enter at the end of the text start the next line (scripts). `change="insert"` underlines it in accent (a line the agent added, still editable); `change="delete"` strikes it in accent and makes it read-only until reviewed.
- `TagInput` (tags like a Notion multi-select: chips with ×, then a box to type in; typing filters, Enter picks the highlighted tag or creates one from the text, arrows move, Backspace in an empty box removes the last tag, Escape closes the list). Used for an idea's lists.
- `LinkField` (an optional link on a line: the site, short, in mono with an external-link icon, opening in a new tab, plus a pencil to change it; without one, a ghost "Add link". Editing is a small box: Enter saves, Escape cancels, empty removes, text that isn't a link says so). `OutLink` is the read-only link alone. `toLink` / `linkLabel` in `src/domain/urls.ts` decide what's a link and how it reads.
- `DateField` (a date `Input` that saves when you leave it or press Enter, never per keystroke; Escape, an invalid date or one before `min` puts the saved value back).
- `TimeField` (mono, 52 px; estimated values in `ink-4`, pinned values in `ink`, weight 500).
- `AgentCaret` (the 12 px accent up chevron, with `aria-label` "Changed by the agent" or "Suggested by the agent"). With `onClick` it's a button that selects its receipt; with `to` (the phone's) it's a link to its receipt's thread, with a 44 px tap area there. It also sits before "N agent changes today" in the status bar.
- `Receipt` and `ReceiptList` (the caret, a 14 px medium title, mono tool + detail, Open and Undo on the right; receipts sit together in one white card divided by hairlines).
- `Suggestion` (accent-underlined proposed text with Accept and Dismiss).
- `TrackedChange` (deleted text struck in accent; inserted text underlined in accent, offset 4–5 px).
- `ReviewBar` (a `raised` bar with the caret: what the agent's pending rewrite did, then Compare, Reject all and Accept all).
- `DiffText` (a pending rewrite as one sentence, like suggestion mode: removed words struck in accent, added words underlined in accent; when little is shared, the old line struck whole, then the new one).
- `ScriptLine` (a Doc-style line: a 64 px gutter for its tools, then the line; `raised` when selected) and `SelectionBar` (sticky: "3 lines selected", then Comment, Delete, clear).
- `StageSteps` (a piece's stages as a waterfall: done steps ticked and clickable to go back, the current one on `raised`, later ones in `ink-4`; an Idea step links to the idea).
- `FilmingNote` (a grey inline tag under a Doc-style line, "Film" plus the editable note).
- `ScriptComment` (a comment on a line in a `raised` box: its text, "Send to agent" until sent, then "Sent to the agent", and Resolve).
- `DragHandle` (a grip button: drag to reorder a row, or Alt with up or down; where rows can be selected, click or Space selects, Shift for a range, and other keys pass to the screen: arrows between rows, Delete, Escape) and `RowTools` (row actions that show while the row, marked `group`, is hovered or has focus, or always when `show`).
- `FramingIcon` (a 24 × 16 diagram: how much of a person fills the frame, a hand insert, or a screen) and `FramingSelect` (the framing dropdown with its diagram).
- `CopyButton` (copies text; reads "Copied" for a moment; disabled when there's nothing to copy).
- `ThumbnailSketch` (a thumbnail concept: a 16:9 `raised` frame, a face placeholder and the cover words).
- `FeedPreview` ("What people see in the feed": name, the text up to the cut, "…see more" in `ink-3`, an optional cover).
- `FileDrop` (a dashed slot for an export: drop a file, only its name is kept in phase 1, or type a link in the field it holds).
- `CapacityMeter` (an 80 × 4 px bar plus a mono label "11 h planned · 12 h available", adding "· 2 h over" when over; the bar is `ink`, and `accent` only with `preview`, the agent's overload preview).
- `Progress` (a 4 px bar).
- `Banner` (`raised` background, an icon and a sentence; for system notes like "CDE doesn't post for you").
- `DecisionCard` (a radio card: title plus consequence text; used for slips, overload choices, script style on first run), inside a `DecisionGroup` (a fieldset with the question as its legend).
- `EmptyState` (one plain sentence about what will appear and when; no illustration; an optional action, usually the one thing that fills it). `size="sm"` for narrow places (a board column, a research list). `LoadError` is the screen a failed load shows: "Couldn't load this. Reload to try again." with Reload.
- `Skeleton` (grey rows in `raised` while data loads; announced as a status).
- `Sheet` (a right-side drawer: New idea, Make it, Posts, the change log). A native `<dialog>`: focus is trapped, Escape and a backdrop click close it, focus returns to the opener. On the phone's pages (`/m`) it rises from the bottom instead, by itself, so no caller can forget. A `footer` holds the sheet's actions (primary first) and adds Cancel beside them; a field marked `data-autofocus` gets focus when it opens. On the phone it rises from the bottom of the 390 px phone column (`w-phone`, rounded top corners), as tall as its content and never taller than the screen (the phone's + sheet, and Make it and New idea there).
- `Kbd`.
- `Message` (a chat message: the user's in a `raised` bubble on the right, the agent's as plain text with receipts under it), `MessageTime` ("Today, 16:42", centred mono, where a day starts) and `Composer` (`initialText` starts it filled, e.g. "Research: "; one box: "Message the agent", then the mono context line and a black Send button; Enter sends, Shift+Enter adds a line). With `voice` (the phone's thread) a ghost `MicButton` sits before Send, and while listening the context line reads "Listening… 0:03 Let go when you're done."; what's heard is added to the box.
- `MicButton` (hold to talk, simulated: press and hold, let go to stop; Enter or Space starts and a second press stops, for keyboards; `aria-pressed` while listening). Full size it's a `Button size="lg"` reading "Hold to talk" / "Listening… 0:03" (New idea on the phone); `compact` is icon only (Mic, Square while listening), in the `Composer`. It takes a `Voice` (`listening`, `start`, `stop`), which `useSimulatedVoice` gives.
- `DropZone` (anything you can drop a card or calendar item on; the selection ring shows while dragging over) and `startDrag` / `readDrag` for what's being dragged.
- `DayNumber` (a day's number; today's in an `ink` circle; grows for "1 Dec").
- `Popover` (a small panel by the thing that opened it, like a day's full list from "+N more"; native popover, so Escape and a click outside close it; focus moves into it).
- `DayCell` (one day, and a drop zone). `cell`: a square in the month grid, whose hairlines come from the grid (`gap-px` over `line`); all squares are the same size and clip what doesn't fit; days outside the month on `bg`. `column`: a day in the Next 7 days strip, under a mono header with a hairline, or a 2 px `ink` line and "· today". Days off are hatched with "Day off" in both.
- `Toast` (a short note after something the user did, usually with Undo; bottom centre, closes after 8 s but never while hovered or focused). User actions get a toast, never a receipt. Alt+Z presses the open toast's Undo, so it is reachable without a mouse; the host keeps one live region in the page that announces each toast.

Icons come from `lucide-react` (import each icon by name), 16 px with stroke 1.75 on desktop, 20 px on phone, always next to a text label or with `aria-label`.

## Patterns

- **Agent changed something:** an `AgentCaret` next to the thing, and a `Receipt` in the agent panel. Both link to each other: the caret selects its receipt (`?change=<id>`), the receipt's Open goes to the thing. Undo restores the previous state exactly. If you've changed the thing since, Undo refuses and says so, so it never throws away your own edits. Carets show for changes made today that haven't been undone.
- **User moved something:** a `Toast` with Undo. Drag with the mouse, or focus the item and press Alt with an arrow (board cards: ← → between stages; calendar items: ← → a day, ↑ ↓ a week in month view or 30 minutes in week view; tray items: ↓ for tomorrow).
- **Lists the agent fills (an idea's research, thumbnail concepts, lists of ideas):** every line is edited in place (`EditableText`), research lines can carry a `LinkField` ("Add link" shows on hover or keyboard focus only), removed with a ghost trash button (a `Toast` with Undo), and added to with an `Input` and "Add" below. What the agent added is exactly as editable as what you typed; asking the agent again is never the only way to change it.
- **Agent wants to change user content:** a `Suggestion` under the block. Nothing else moves.
- **Pending agent rewrite:** a review bar above the script ("The agent rewrote 4 lines and cut 2 in v3 · 16:51") with Compare with v2, Reject all and Accept all. Each changed line reads as one sentence (`DiffText`) with its own Accept and Reject.
- **The agent asks the user to decide:** `DecisionCard`s with consequences, a primary "Do this", and a secondary "Ask me tonight" or "Not now". When making something would overload a week, the choices are the next date that fits, a short instead (when it fits) and "Make it anyway"; each consequence reads as the whole load of the weeks it touches ("14 h of your 12 h that week"), and there is a `CapacityMeter` in `preview` for each of those weeks, labelled "Week of Mon 14 Dec". Once answered: "You chose: …", or "Nothing was made." when its idea was made or removed meanwhile.
- **An idea's page:** the title with the primary **Make it** beside it (the step onto the board, like a piece's next-step button), then the stage strip with Idea current; then properties as label / value rows (Pillar, Lists, Why now); then notes, Made as, and the research.
- **Make it (a `Sheet`, the only way onto the board):** "What to make": one `Checkbox` per format with its `FormatIcon` (a format already made says "Made · Writing" beside it). A ticked format shows where it goes (`Checkbox`es, only platforms that format can go to), its publish date (`DateField`, suggested by the planner and changeable) and one line per week it puts work in, in mono ("Week of Mon 21 Dec: 8 h of your 17 h with this"; a short on a Monday can load the week before). A full week adds "The week of Mon 14 Dec runs 10 h over.", and a date too soon for the work "There isn't time to shoot and edit before Mon 14.", with small buttons for the next date that fits and, when no short is ticked, a short instead; the primary button then reads "Make it anyway". A day off says so. The primary is "Make it" or "Make 2 pieces". Done: a `Toast` with Undo ("Made 2 pieces from …").
- **New idea (a `Sheet`, from Ideas, the board, a find or a result):** working title, pillar, notes, and a `Toggle` "Make it now" that shows the Make it fields in the same sheet. Without it: "Add idea", then the idea page. With it: "Add and make it", and a toast whose Undo removes the pieces and the idea.
- **The agent proposes pieces to make (proposal card, a `Card` in the agent panel):** the week, then one row per piece: a checkbox with the title; under it the format (`Select`), the publish date (`DateField`), the hours in mono; then the platforms, "Fri 25 is a day off" when it is, and "not enough days before it for all the work" when a date picked by hand is too soon. A `CapacityMeter` in `preview` for each week the ticked rows put work in, labelled "Week of Mon 21 Dec", counts that week's existing work plus theirs. A primary "Make N" (disabled at 0) and a ghost "Not now". Every row can be changed by hand before approving, not only unticked; nothing is made until Make. Once answered, the card becomes one muted line: "Made 3 pieces." or "Not now." The meter's "available" here is the weekly hours, and "planned" includes work already in that week.
- **Format identity:** a tinted item or a dot. Outlined items (inset ring in the family colour, or `line-strong` for neutral work) mean work blocks or targets, not posts.
- **Calendar:** month and week, like a familiar calendar app. Month: equal squares that fill the height, one-line items (marker, time, title), then "N more" opening that day's list. Week: day headers, an all-day row for untimed work and days off, then a 24-hour grid that opens at 07:00 (48 px an hour); posts take 30 minutes, work its hours; overlapping items share the width; drops snap to 15 minutes. Unscheduled posts sit in one fixed-height row above, which scrolls sideways.
- **Days off:** a diagonal hatch (`bg` and `raised` stripes, 6 px; the `hatch` utility in `tokens.css`) with the label "Day off".
- **Loading:** skeleton rows in `raised`. No spinners on whole pages.
- **A screen fails:** an error panel in place of the screen, inside the shell so the sidebar still works (the whole window only if the shell itself fails). It says nothing is lost, then Reload (primary), Go to the board, and Reset demo data, with "Details for a developer" folded away. A missing page offers Go to the board.

## Copy

- Plain English for creators. Short sentences. No hype, no exclamation marks, no "Oops".
- Say what happened, then what they can do: "Queued, and the text post is a LinkedIn output under the carousel."
- Be honest about limits: "I can only see the numbers you typed in, so this is a pattern, not a reason."
- Developer words (MCP, tool, terminal, JSON) appear only in Advanced and in mono receipt details.

## Don't

Emoji, gradients, coloured left borders, glass blur, drop shadows bigger than 2 px, accent on anything the agent didn't touch, more than one primary button per area, centred body text, Title Case, icons without labels, placeholder lorem ipsum.
