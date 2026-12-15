# CDE product spec

This is what to build and how to know each screen is right. The rules in `CLAUDE.md` apply everywhere and aren't repeated here. CDE runs as an installable Mac app (`CDE.app` / `.dmg`) powered by the creator's own Claude Code (your Claude plan or `ANTHROPIC_API_KEY`) over `cde-mcp` with per-thread memory, receipts, and safe Undo—with **Window → Open Phone Window** opening `/m` at 390 px wide, live-synced through the main process. The browser demo (`npm run dev`) continues to run against the scripted mock agent.

## Who it's for

Solo creators and small teams who make short and long video, articles (LinkedIn, Medium) and photo posts, in any niche. They are not developers. Many already pay for Claude, so CDE uses their own plan instead of adding another subscription.

## The core loop

1. **Ideas decides what.** Overnight, CDE checks the creator's research topics and shows what's new, each with a reason it fits. The creator keeps ideas (their own, or ones the agent suggests), adds notes and research, and makes an idea into pieces with Make it, one at a time or a week at once through an agent proposal they approve. Make it is the only way work reaches the board.
2. **Board shows how far along.** Every piece moves through Queued, Writing, Production, Editing, Scheduled, Published.
3. **Calendar shows when.** Every post, shoot day, edit day and deadline, derived from the same data.
4. **A piece is where the work happens:** script, shot list, edit prep, publish kit, research, results.
5. **Results feed back into Ideas.** The creator types in numbers 48 hours after posting. "What's working" ranks future finds.

## Layout

- Both side panels can be hidden and brought back; the choice is remembered.
- Left sidebar (248 px): wordmark, studio name, search (disabled until a milestone builds it), then Ideas (with the count of ideas not made yet), Board (with count), Calendar. Workspace is pinned to the bottom.
- Right agent panel (360 px) on Ideas, Board, Calendar and piece screens. It's hidden on Workspace.
- Status bar (28 px, light, monospaced) across the bottom. Left: agent connection ("Claude Code · your plan", green dot), "Research checked 07:00". Right: "N agent changes today" (opens the change log), "Saved on this Mac · phone synced HH:MM".

## Agent panel (shared)

- Header: "Agent", state ("Claude Code · idle" / "working…").
- Thread for the current context (each piece has its own thread; the board and calendar share one).
- Agent messages can carry receipts: tool name in mono, a one-line summary, and Undo or Open.
- Composer, with the context shown underneath ("Context: script v3, 1 comment").
- With Workspace > Setup > Advanced > "Show terminal" on, a Terminal tab appears. In phase 1 it shows the mock tool calls as log lines.

## Screens and their checklists

### 1. First run (`/welcome`)
Shown when the db is empty.
- [ ] Explains in one sentence that no history is needed and guesses will adjust.
- [ ] "How do you write scripts?": Like a doc / Two columns / Timed, with a shot list / I don't script. This sets the template defaults.
- [ ] Brand voice from three questions (who it's for, three words, optional pasted text) when the creator has no posts. The pasted text is used once to set sentence length and isn't stored.
- [ ] Weekly hours, days off, and a time-per-format table where every row is tagged "Starting guess". The guesses run slow on purpose.
- [ ] "What's working" empty state: patterns appear after about 5 posts with numbers.
- [ ] One research topic field with "Suggest sources".
- [ ] "Start with Ideas" and "Skip for now".

### 2. Ideas (`/ideas`, `/ideas/:ideaId`, `/ideas/finds`)
Ideas is for thinking; the board is for making. There is one way between them: **Make it**. The agent panel sits on the right, as on the board. The idea list and Finds share one conversation; each idea has its own (the "zoom in").

**The flow:** capture (New idea, from anywhere, or ideas the agent suggests) → develop (the idea page: your notes and the research) → Make it (formats, where each goes, a date that fits your week) → make (the board and the piece) → publish → learn (Results, then "Make a follow-up" back to Ideas). With or without the agent, every step ends in the same place.

**An idea is the story.** It holds what's true whatever the format: title, pillar, lists, why now, finds, your notes, and its research: what to do before making it, and its sources. It has no formats until it's made: you pick them at Make it. Each format you make becomes its own piece on the board, with its own stages, script, shoot and edit. Posts that reuse the same work stay inside the piece: the same short on three platforms, a long video's vertical cut, a teaser, a cross-post. An idea can be made again later as another format ("Make another format").

**Make it (a format becomes a piece).** One sheet, from the idea page, an idea's row, New idea ("Make it now") or "Make another format". Tick one or more formats (the agent's suggested format is ticked for an idea with nothing made). For each: where it goes (only platforms the format can go to) and the publish date, suggested by the planner (your hours, days off, one main post a day, how long the format takes you) and changeable. Each week touched shows its load, counting work in the week it's done, so a short on a Monday can load the week before ("Week of Mon 14 Dec: 27 h of your 17 h with this"). A week that runs over says which week and by how much; a date too soon for the work says so ("There isn't time to shoot and edit before Mon 14."). Either way it offers the next date that fits or a short instead, and the button then reads "Make it anyway". Making puts each piece in Queued with an empty script, its main posts dated at each platform's time, its shoot and edit days on the calendar, and whatever is still open in "Before you make it" as prep tasks, two days before the post (with its first piece only). A toast confirms it, with Undo.

**Fill my week (the agent, several Make its at once).** In the Ideas conversation ("Fill my week", "Plan next week"), the agent proposes pieces for the week the planner picks: ideas with nothing made yet, newest reason first, each in its suggested format. The proposal is a card in the panel: the week and its notes (days off, work already there), then one row per piece with a tick, its format, its publish date (both changeable by hand) and its hours, a capacity meter for each week the ticked rows put work in (worked out again after every change), "Make N" and "Not now". Nothing is made until Make. Making runs `make_pieces`: the same result as Make it for each ticked row, as one receipt with Undo. A row whose idea was made by hand or removed since is skipped and said so. "Add a desk tour video on Wednesday" adds the idea and proposes it the same way; if it would overload a week its work lands in, or there isn't time for the work before the date, the card offers the choices instead (the next date that fits, a short instead, make it anyway).

**Idea list (`/ideas`)**, with tabs Ideas · Finds
- [ ] A strategy strip on top: each pillar and the number of guardrails, linking to Workspace > Content.
- [ ] Lists ("This week's ideas", the agent's or your own) as filter chips, plus All. With a list chosen, "Remove list" (its ideas stay; Undo puts the list back on them, keeping any edits made since). A filter for pillar.
- [ ] A table of ideas with nothing made yet: working title, pillar, why now (the find's source and date, never invented), and Make it with the suggested format (each row's button is named for its idea). A row opens the idea; Make it opens the sheet. When every idea has been made: "Every idea here has been made. Add a new one, or ask the agent for ideas from your research."
- [ ] "Made into pieces (N)", folded: ideas something was made from, each with its pieces and their stages.
- [ ] "New idea": title, pillar, notes, and "Make it now". Asking the agent ("Give me ideas from this morning's finds") creates a list with a receipt and Undo.
- [ ] Finds tab: every find and research brief, with "Make it an idea" (New idea with the find filled in) and "Talk about this".
- [ ] The sidebar counts ideas with nothing made yet.

**Idea page (`/ideas/:ideaId`)**
- [ ] Header: breadcrumb, editable title with **Make it** (primary, with an arrow) beside it ("Make another format" once something is made), then the stage strip a piece shows (Idea, Queued … Published) with Idea current, and a line saying what Make it does.
- [ ] Properties, one per row like a document's properties: Pillar (a select), Lists (tags like a Notion multi-select: type to filter, Enter picks or creates a list, × or Backspace removes). Why now isn't shown here; it stays in the idea list, where it orders ideas. The engagement pattern isn't shown here; it stays the agent's own advice (it shapes the starter hook).
- [ ] Notes: the creator's own, saved when you leave the field. The agent never writes here. They show on every piece made from the idea.
- [ ] Made as (once something is made): each piece with its format, platforms and stage, linking to it, and "Make another format".
- [ ] The idea's research, shared by everything made from it, in two parts. **Before you make it**: one checklist of what to read, watch, get or try first, each with an optional note and an optional link; anything not ticked becomes a task two days before the first piece goes out. **Sources**: where the research came from, each with a note and an optional link. A link shows as the site ("nytimes.com/wirecutter") and opens in a new tab; "Add link" appears when you hover a line; pasting an address into Add makes a linked line. Every line can be edited, ticked, removed (with Undo) or added by hand; the agent fills them too.
- [ ] Remove idea, only while nothing is made from it, with Undo.
- [ ] The idea's own thread, for research: "Research this" (progress, then sources and three things to read added to the idea). Asked for a hook, script or caption, it says those are written on the piece. Each change is a receipt with Undo.

### 3. Board (`/board`)
- [ ] Header: "N pieces · M posts", format filter (All, Video, Article, Photo, with counts), and "New idea" (the same sheet as in Ideas, with "Make it now"). Every piece comes from an idea, so there is no separate New piece.
- [ ] Empty: "Nothing on the board yet. Add a new idea and make it, or open one in Ideas and press Make it."
- [ ] A card whose idea has other pieces says so: "1 of 2 from this idea".
- [ ] "Next 7 days" strip: one column per day, today marked, with items for posts, shoots, B-roll and export deadlines (filled for posts, outlined for work). Each item is two short lines (time or work, then the title); at most 3 per day, then "+N more" to the calendar. It can be hidden, so the columns come first.
- [ ] Six columns, each with a one-line description: Queued ("Made from an idea, not started yet"), Writing ("Scripting, outline, drafting"), Production ("Shot list and shooting"), Editing ("Cutting, captions and exports"), Scheduled ("Ready. Reminders set on your phone"), Published ("Out. Add numbers after 48 hours"). All six share the width: no horizontal scroll. Hide the side panels for more room.
- [ ] A card shows: format icon and name, title, output chips (YouTube, TikTok, Reels, Shorts, LinkedIn teaser…), a mono meta line (stage detail or date), an accent caret if the agent changed it, and due after-posting tasks on Published cards.
- [ ] Drag a card between columns, by mouse and keyboard.
- [ ] Clicking a card opens the piece on the tab that matches its stage.

### 4. Calendar (`/calendar`)
- [ ] Month and week views, chosen in the URL. Today marked. Previous and next, and Today.
- [ ] Month: equal squares filling the height; what doesn't fit becomes "N more", which opens that day's list.
- [ ] Week: an all-day row (untimed work, days off) and an hour grid; posts at their time, work for its hours; drag or Alt + arrows to change the day or the time.
- [ ] One item per output: time, platform and title, tinted by format.
- [ ] Work blocks (shoot, edit, B-roll, export due, target) are outlined, not filled.
- [ ] Days off are hatched and labelled "Day off". Nothing auto-planned may land on them.
- [ ] Unscheduled tray above the grid, one row of fixed height that scrolls sideways, so the grid never moves. Drag onto a day (or a time in week view) to schedule.
- [ ] Footer note: "Times are reminders. CDE doesn't post for you."
- [ ] Moving an item here moves it everywhere (publish kit, board meta, Next 7 days).

### 5. Piece (`/pieces/:id/:tab`)
Header: breadcrumb (Board / stage), title, a subtitle naming the format, outputs and key date with a **Posts** button and **Remove piece** (with Undo; refused once a post is out), "From the idea …" with its other formats and their stages, then the stages as a waterfall (Idea, Queued, Writing, Production, Editing, Scheduled, Published) with one primary button for the next step ("Start writing", "Start production", "Ready to schedule"). A done step can be clicked to go back; nothing is lost going back. Stages a format has no work for are skipped (an article has no Production or Editing).

**Posts** (a sheet, at any stage): every post the piece has, with when it goes out (editable) and Remove (not the last main post, not one another post links to, not one already out; Undo puts it back). "Add a post": another platform, a vertical cut (long videos), a teaser, or a cross-post (articles). A teaser goes out the day before and links to the main post; a vertical cut the day after; a cross-post two days after. Platforms are only the ones the format can go to (a short: TikTok, Reels, Shorts, LinkedIn).

Tabs depend on the piece: Research (your notes on the idea first, then its finds, reading and sources), Script (Draft for articles), Shot list (only if on), Edit (video only), Publish kit, Results. A photo post is photos and a caption, so photo pieces get Research, Photos, Publish kit and Results. Creation and packaging tabs (including Publish kit) are open from Queued so creators can draft titles, thumbnails, and hooks before writing the script, while "I posted it" enables once the piece reaches Editing or Scheduled and Results stays locked until Published. Opening a piece still lands on the tab for its current stage. The board moves pieces one stage forward at a time, and back freely.

**Script tab**
- [ ] An empty script (every piece starts empty): "Write it yourself, or ask the agent for a first draft.", with Start writing and "Write a first draft" (the agent writes a starter for the format, with [brackets] for what only you know, as a receipt with Undo; it never writes over lines that are there).
- [ ] Style switcher (Doc / Two columns / Timed), formatting buttons (heading, list, comment; bold and italic wait for a rich-text editor after phase 1), word count and read-aloud estimate.
- [ ] **Doc:** a page. Headings and paragraphs, freely typed. Optional grey filming notes (inline tags). "Make a shot list" turns the notes into shots.
- [ ] **Two columns:** Audio and Visual per row, both editable.
- [ ] **Timed:** adds a time per row. Grey times are estimated from reading speed (words per second, set in Planning). Typing a time pins it (shown dark). Toggle: Estimated / Set by hand.
- [ ] Add row, add section, reorder rows, delete rows. Enter at the end of a line makes a new row; Backspace in an empty one deletes it.
- [ ] Select lines with their handles (click, Shift-click for a range, or Space and Shift with arrows) to comment on them together or delete them (Delete key), with Undo.
- [ ] Doc is full width, like the other styles. In Two columns and Timed the columns keep their widths, whatever the text.
- [ ] Switching style keeps every word. Visual text is kept when moving to Doc, as filming notes.
- [ ] Agent rewrites on blocks the user hasn't touched appear as one sentence per line, like suggestion mode (removed words struck, new words underlined, in accent), each with Accept and Reject, plus an "Agent rewrote 4 lines and cut 2 in v3" bar offering Compare, Reject all and Accept all.
- [ ] On blocks the user has touched, the agent can only attach a suggestion (Accept / Dismiss).
- [ ] Hook options: the agent can propose alternatives inline as radios under the hook.
- [ ] Comments on a line. A comment can be sent to the agent, and its reply is a suggested edit.
- [ ] Versions: v1, v2, v3… with Compare. In Compare, bring back a single line, or restore the whole version as a new one (the current one is kept).

**Shot list tab** (optional; "Delete shot list" is in a menu)
- [ ] Table: #, framing (a dropdown drawn as a small diagram), the line with the shot description and where stacked in one cell (so it fits beside the agent panel), clip, done. Every text cell is editable.
- [ ] Add shot, add group, drag to reorder.
- [ ] Shoot details row: day, location, kit, order.
- [ ] When the script changes, affected shots get suggestions ("The script rewrite touches shots 3 and 7. Review 2"). Shots the user edited are never changed.
- [ ] Clip column: file name and "take 3 of 4". Clips come from the piece's footage folder: CDE links to the files there and never copies them. "Link a clip" picks one of the folder's unlinked files; "Match by name" links clips named like SC03_T2.mov to shot 03. Unlinking keeps the file.
- [ ] The folder row shows the footage folder by name, how many files it has and how many aren't linked yet, and "Choose folder…" (the system's folder picker; nobody types a path).
- [ ] "Open on phone" and "Print".
- [ ] A script line that promises something later ("the exact setting is in the pinned comment") creates an after-posting task, marked with the caret.

**Photos tab** (photo pieces, opens at Production)
- [ ] The photos to take (what each one is), the photo picked for each from the photos folder (linked, never copied; "Fill in order" links the folder's photos in the order they were taken), and whether it goes in the post, in order.
- [ ] The post's caption and hashtags, the same ones the Publish kit shows.

**Edit tab** (video)
- [ ] B-roll list built from the shot list: #, shot, where it goes (time), clip with kept take, or "Not shot yet".
- [ ] Hand-off: "Download the B-roll list" (CSV) and "Print", for whoever edits. Timelines for CapCut, Premiere, Final Cut and Resolve come once CDE can read the footage (phase 4).
- [ ] Exports: latest cut, plus a slot per output format (16:9 master, 9:16 cut). Drop a file or link one.
- [ ] The footage folder row, as on the shot list.
- [ ] Slip state: when a task that blocks a deadline goes overdue, a banner offers 2 to 3 options with consequences ("Film Tue 15 at 07:00: export still makes Thu 17", "Use stock footage", "Move the video to Sun 20, its other posts move with it"), plus Do this and Ask me tonight. Nothing changes until the user picks.

**Publish kit tab**
- [ ] A banner: "CDE doesn't post for you. At each time your phone gets a reminder with the video and caption ready to copy."
- [ ] YouTube: title options with character counts, thumbnail concepts as sketches with a reason each (each editable and removable, with Undo, and you can add your own), description with chapters built from script times, tags.
- [ ] Vertical cut: one card per platform (TikTok, Reels, Shorts), each with time, caption or title, cover text, hashtags and Copy. Captions differ by platform.
- [ ] LinkedIn: headline options and a "What people see in the feed" preview with the cut line, cover and paste format. Medium: title, subtitle, up to 5 tags, copy as HTML, link back to the original.
- [ ] Teaser rule: if an output links to one that isn't live yet, show the problem and the fix (reword as "out Friday at 7pm", plus a task to add the link later).
- [ ] After posting: tasks with due times (pin comment, reply to comments for the first hour, add a link, add 48-hour numbers).
- [ ] "Set N reminders" (primary). This sets each output's status to reminder-set, puts it on the phone's Today tab, moves the piece to Scheduled, and adds the usual after-posting tasks.
- [ ] Each post has "I posted it" on desktop too. The piece counts as published once its main post is out.

**Results tab**
- [ ] 48-hour numbers per output: views, likes, saves, comments, follows. Typed in, or pasted as a screenshot (in phase 1 the screenshot is simulated: show an "agent read these numbers" receipt).
- [ ] "What's working": insights over the last 30 days, each naming the post count it's based on, with a small bar comparison and an action ("Make more desk posts", "Schedule LinkedIn at 08:30").
- [ ] "Make a follow-up": New idea titled "‹title›, part 2", with its pillar and the piece's finds.

### 6. Workspace (`/workspace/:tab`)
Three tabs: what you make (Content), how you work (Planning), and setting CDE up (Setup). Old tab addresses (agent, strategy, topics, voice, templates, phone, advanced) redirect to the tab that now holds them. Every setting here is used by something: the planner, new pieces, the agent, or the status bar.
- [ ] **Content:** pillars (name, what it covers; ideas are filed and filtered by them); research topics (a table: topic, where it looks, new this morning, Edit; add a topic in plain words with Suggest sources, Add or Skip each); voice (who it's for, how you sound as numbered rules, words you never use as removable tags; "Drafted by the agent from 3 posts" with the caret until you change it); guardrails the agent checks every script and caption against.
- [ ] **Planning:** hours a week, reading speed (words a second, for script times), days off (tags plus "Add days off"); then one table of formats: the time it takes you ("12 h over 5 days", based on N pieces or "Starting guess"), where a new piece of it goes (only platforms it can go to), its script style and whether it has a shot list. Any piece can still change these.
- [ ] **Setup:** how the agent runs ("Your Claude plan" / "API key") and the sign-in state ("You signed in through Claude Code itself. CDE never sees your login."); the paired phone (what it's for, last sync, Unpair); the default footage folder (chosen with the folder picker); Advanced (collapsed): show terminal tab, show tool count in status bar, the cde-mcp row, reset demo data, start empty.
- [ ] Removed because nothing used them: engagement patterns as a setting (the agent keeps them as its own advice), how often research runs (it runs every morning), a template's "times" switch, and the phone's per-feature toggles.

### 7. Phone (`/m/*`, phone-width layout)
The phone is CDE on a smaller screen: the same ideas, pieces, scripts, captions and agent threads, the same words and the same product rules. In phase 1 it is a set of routes at `/m`, 390 px wide, sharing the Mac's mock db. Open the Mac in one window and `/m` in another: a change in either shows in the other within a second, without a reload. Design: `docs/superpowers/specs/2026-12-14-phone-app-design.md`.

Phone screens hold layout only. Every rule and every read or write goes through `src/domain` and the hooks, and where a Mac part works at 390 px the phone uses it as it is (idea notes, research, lists, Make it, the script editor, the publish kit, results, the agent's thread), so behaviour is the same on both.

- [ ] **Frame:** bottom tabs Today, Ideas, Board, Calendar, Agent (20 px icons with labels). A **+** button floats above the tabs on Today, Ideas (and Finds) and Board. Every tap target is at least 44 px (see Touch targets in `docs/DESIGN.md`). Toasts sit inside the phone column, above the tabs.
- [ ] **+ sheet** (rises from the bottom): New idea (type it or hold to talk; simulated, the words appear in the box to fix before adding; recent captures with "In your ideas"; the idea is marked as from the phone), Save a link (paste a link, an optional note that becomes its title, a preview, "Save to Finds", and, only while the Mac is asleep, a note that the link is kept and shows in Finds on the Mac when it wakes), New chat. `?add=idea`, `?add=link` and `?add=chat` open it on one of them.
- [ ] **Today (`/m`):**
  - "N things need you", only when there is something: open agent choices, newest first (a Fill my week proposal not yet made or dismissed: "Fill my week: 4 pieces to approve"; an overload choice not yet picked), then slipping pieces (rule 13). A choice opens its thread at that message; a slip opens the piece, where its options are. It lists three, then "See all N" opens the rest in the card itself ("Show fewer" folds it back), since the Agent tab doesn't list slips. A proposal counts only its ticked rows ("1 piece to approve").
  - Schedule: today's work (shoot, edit, B-roll, export), posts with a reminder set, then tasks due today, in time order. A shoot opens Shoot for that piece. A post expands into its reminder card: platform and time, the video file when it's exported, the caption with Copy, cover text with Copy, "Open TikTok" (the app the post is made in), "I posted it", "Remind me in 30 minutes" (rule 8). A task can be ticked; a ticked one stays listed, ticked, so it can be unticked. On a day off it says so.
  - Coming up: reminders for the next seven days, as the same cards, and a line counting the week's posts with no reminder yet ("Set them from the piece's Publish kit on your Mac.").
  - Pick up where you left off: the three threads with the latest messages, from either device, each opening its thread. Pieces whose script changed aren't listed yet, since scripts carry no edit time.
- [ ] **Ideas (`/m/ideas`, `/m/ideas/finds`):** the idea bank newest first, with the lists as a filter (All plus each list) and a switch to Finds. Each row shows its lists and "Made as N". Finds is the Mac's list stacked: "Make it an idea" opens New idea from the bottom, and "Talk about this" asks the agent and opens the ideas thread.
- [ ] **Idea page (`/m/ideas/:ideaId`):** the Mac's idea page stacked: the title (editable), **Make it** (or "Make another format"), **Chat** (opens `idea:<id>`), lists, notes, before you make it, sources, Made as, and Remove idea while nothing is made from it. Everything edits in place, with the same Undo as the Mac (rule 1). Make it is the Mac's Make it sheet, from the bottom: the same form, suggested dates and overload checks (rule 4, rule 6).
- [ ] **Board (`/m/board`):** the six stages stacked, each with its count and its pieces (format dot, title, one-line status). "Move to…" on each piece moves it a stage (the same steps the Mac allows), with a toast and Undo. No drag. A piece the agent changed today carries the caret, which opens its receipt in the conversation that holds it (`/m/agent/<thread>?change=<id>`, the piece's own if none does).
- [ ] **Piece page (`/m/pieces/:id`):** the title, format and stage, **Chat** (opens `piece:<id>`), then a slip if the piece has one: its options at the top of the page, from the same panel as the Mac's Edit tab, and picking one works from the phone (rule 13). Then the Mac's tabs for that stage (`?tab=` holds the current one, so a receipt's Open lands on it):
  - Script (Draft for an article): Doc view, editable, with comments, tracked changes to review and the agent's suggestions to accept or dismiss. A Two columns or Timed script shows as Doc lines of the same text, so nothing is lost and the style stays (rule 12). "Switch script style on your Mac." (and make a shot list there).
  - Shot list: read only, camera shots then screen recordings, each with its kept take ("Take 3 of 4"), and **Start filming** opening Shoot. "Build or reorder the shot list on your Mac."
  - Research, Publish and Results: the Mac's tabs. Captions, cover text, hashtags and times are editable; reminders can be set; numbers can be typed in.
  - Edit: "Open this on your Mac. It works with the footage files there."
  - Photos: "Open this on your Mac. It works with the photo files there." Photo captions stay in Publish.
- [ ] **Shoot (`/m/shoot/:pieceId`):** unchanged from M8. Reached from a shoot on Today or from Start filming, not from a tab. The current shot card ("Filming now · 03 · new clips go to this shot"), its takes with Keep, Another take and Next shot, then the shot list grouped by camera and screen recordings with kept takes. Tap any shot to film it next.
- [ ] **Calendar (`/m/calendar`):** an agenda, not a grid. A Week / Month switch (`?view=`), previous, next and Today. Every day in the range is listed, empty ones too, with "Day off" where it is one, then its posts and its shoot, edit, B-roll and export items, from the same derivation the Mac's calendar uses (rule 7). Like the Mac's calendar it shows no tasks; tasks due today are on Today. Tapping an item opens its piece. Each item has a date field: changing it is the Mac's drag (same checks, same toast, same Undo), keeping a post's time. A teaser moved before what it links to is not refused, as on the Mac: the piece's Publish kit flags the link order and offers the agent's fix, a reword plus a task to add the link (rule 9). Items the agent changed today carry the caret, which opens its receipt as on the Board.
- [ ] **Agent (`/m/agent`):** **Waiting on you** first (threads with an open choice, each opening at that choice), then **Recent**. These are the Mac panel's threads: `ideas`, `board` ("Your week"), one per idea and one per piece. No new kind of thread. **New chat** opens the + sheet on New chat: your ideas, your week, an idea (with a search) or a piece; it opens that thread.
- [ ] **Mac awake / Mac asleep:** shown under the Agent title, with a demo button: "Demo: put your Mac to sleep" / "Demo: wake your Mac". It is stored in the mock db, so both windows agree; it is demo state, not a setting. While the Mac is asleep, a message you send is saved and marked "Waiting for your Mac", and the agent doesn't answer. When the Mac wakes, it answers the waiting messages in order.
- [ ] **Thread (`/m/agent/:thread`):** the Mac's agent panel at full screen: messages, receipts with Open and Undo (rule 3; Open goes to the phone's page for the thing), proposal cards with editable rows and Make, overload choices, research and brief cards, and the composer, with a mic beside Send: hold to talk (or a tap to start and another to stop, for keyboards), and the words, simulated as in New idea, are added to the box to fix before sending. A link at the top opens the idea or piece. A thread that's about a removed idea or piece says so instead of failing.
- [ ] **Agent buttons on the phone (rule 3):** a change the agent makes from a button (Do this on a slip, Use a screenshot, the teaser's link-order fix) shows a toast with its summary and Undo, as well as its receipt in the piece's conversation. While the Mac is asleep these buttons, choices on proposal and overload cards, and sending a script comment say "Your Mac is asleep. Wake it to do this." and change nothing.
- [ ] **Shared parts link to the phone's pages:** Made as, New idea, Finds, "Edit on the idea", "Make a follow-up", "What's working" and the error page stay on `/m`. An insight whose action is Workspace says "Change this on your Mac." instead. Sheets rise from the bottom by themselves.
- [ ] **Mac only:** matching footage, exports, photo files, building or reordering a shot list, switching script style, Workspace. The phone says so in one line where these would appear, and never hides that the thing exists.
- [ ] **Old addresses:** `/m/today` and `/m/shoot` open Today; `/m/capture` opens Today with the + sheet on New idea; `/m/share` opens it on Save a link.
- [ ] Works with the seed data and with Start empty (each tab has its empty state). `?reset=1` works on `/m` too.

## Out of scope in phase 1

Real Claude Code, MCP, web research, OAuth, Electron, SQLite, file system access (beyond listing the names, types and dates in a folder the user picks, in browsers that have a folder picker), transcription, video processing, real exports, posting APIs, account connections, sync, dark mode, multiple users.
