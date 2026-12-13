# CDE product spec, phase 1

This is what to build and how to know each screen is right. The rules in `CLAUDE.md` apply everywhere and aren't repeated here.

## Who it's for

Solo creators and small teams who make short and long video, articles (LinkedIn, Medium) and photo posts, in any niche. They are not developers. Many already pay for Claude, so CDE uses their own plan instead of adding another subscription.

## The core loop

1. **Ideas decides what.** Overnight, CDE checks the creator's research topics and shows what's new, each with a reason it fits. The creator chats with the agent, asks it to research a question, and asks for a plan. The plan sits in a tray. Approving it is the only way work reaches the board.
2. **Board shows how far along.** Every approved piece moves through Queued, Writing, Production, Editing, Scheduled, Published.
3. **Calendar shows when.** Every post, shoot day, edit day and deadline, derived from the same data.
4. **A piece is where the work happens:** script, shot list, edit prep, publish kit, research, results.
5. **Results feed back into Ideas.** The creator types in numbers 48 hours after posting. "What's working" ranks future finds.

## Layout

- Both side panels can be hidden and brought back; the choice is remembered.
- Left sidebar (248 px): wordmark, studio name, search (⌘K), then Ideas (with the inbox count), Board (with count), Calendar. Workspace is pinned to the bottom.
- Right agent panel (360 px) on Ideas, Board, Calendar and piece screens. It's hidden on Workspace.
- Status bar (28 px, light, monospaced) across the bottom. Left: agent connection ("Claude Code · your plan", green dot), "Research checked 07:00". Right: "N agent changes today" (opens the change log), "Saved on this Mac · phone synced HH:MM".

## Agent panel (shared)

- Header: "Agent", state ("Claude Code · idle" / "working…").
- Thread for the current context (each piece has its own thread; the board and calendar share one).
- Agent messages can carry receipts: tool name in mono, a one-line summary, and Undo or Open.
- Composer, with the context shown underneath ("Context: script v3, 1 comment").
- With Workspace > Advanced > "Show terminal" on, a Terminal tab appears. In phase 1 it shows the mock tool calls as log lines.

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

### 2. Ideas (`/ideas`, `/ideas/:ideaId`, `/ideas/plans/:planId`)
Ideas is a structured workspace, not one long chat. The agent panel sits on the right, as on the board. The idea bank and plans share one conversation; each idea has its own (the "zoom in").

**Idea bank (`/ideas`)**, with tabs Ideas · Inbox · Plans
- [ ] A strategy strip on top: each pillar and the number of guardrails, linking to Workspace > Strategy.
- [ ] Lists the agent made ("This week's bangers") as filter chips, plus All. A filter for pillar.
- [ ] A table, one row per idea: working title, pillar, engagement pattern, why now (the find's source and date, never invented), and how complete the brief is ("4 of 6"). A row opens the idea.
- [ ] "New idea" (the user's own). Asking the agent ("Give me ideas from this morning's finds") creates a list with a receipt and Undo.
- [ ] When a draft plan exists, a line above the table: week, ideas, hours, and Open plan.
- [ ] Inbox tab: every find and brief, with "Make it an idea" and "Talk about this".
- [ ] Plans tab: drafts and approved plans.
- [ ] Engagement patterns are general advice from the agent, labelled "General pattern" until Results back them.

**Idea page (`/ideas/:ideaId`)**
- [ ] Header: breadcrumb, editable title, pillar, pattern and format; why now with its source; "Add to plan" (primary), or "Open its plan" once it is in one.
- [ ] The brief, fields by format. Every format: Hook (with alternative hooks to pick from), Main content, Close question, Caption. Long video adds Thumbnail and B-roll ideas; short adds B-roll ideas; article adds Outline; carousel adds Slides; photo has Hook, Visual and Caption only.
- [ ] Every field is editable. Fields the agent wrote carry the caret. On a field the user has edited, the agent can only attach a suggestion (Accept / Dismiss).
- [ ] Sources (from research), Learn from (an ordered reading list, each with why, ticked off), Needs (things to get or make first, ticked off), and sequel angles.
- [ ] The idea's own thread: "Research this" (progress, then sources and a reading list added to the brief), "Give me three hooks", "Write the main content", "Draft the caption". Each change is a receipt with Undo.

**Plan page (`/ideas/plans/:planId`)**, the content plan as a live page
- [ ] Header: week, version, capacity meter, and "Approve and queue N" (primary). A line names days off and existing commitments.
- [ ] Calendar table: date, pillar, post (links to its idea), format, hours, status. Before approval the status is Planned; after, it follows the piece and its posts.
- [ ] Edit plan: rows with drag handle, date, format, title, hours, remove; "Add an idea", "Add an empty slot".
- [ ] Briefs: each post's hook and close, linking to its idea.
- [ ] Prep checklist: each idea's open Needs and reading, due a few days before its post. A preview before approval; real tasks (on the calendar, ticked off here) after.
- [ ] A request that overloads the week isn't applied: the agent previews it in the panel with choices (a short instead, swap, add anyway). The meter turns accent only in that preview.
- [ ] Approving runs `queue_plan`: pieces in Queued, posts dated, shoot and edit blocks avoiding days off, prep tasks created, and each script started from its brief (hook, main content, close; caption onto the main posts). Then "N pieces queued, M posts" with Undo and "See them on the board".

### 3. Board (`/board`)
- [ ] Header: "N pieces · M posts", format filter (All, Video, Article, Photo, with counts), "New piece".
- [ ] "Next 7 days" strip: one column per day, today marked, with items for posts, shoots, B-roll and export deadlines (filled for posts, outlined for work). Each item is two short lines (time or work, then the title); at most 3 per day, then "+N more" to the calendar. It can be hidden, so the columns come first.
- [ ] Six columns, each with a one-line description: Queued ("Approved plans. Open one to start writing"), Writing ("Scripting, outline, drafting"), Production ("Shot list and shooting"), Editing ("Cutting, captions and exports"), Scheduled ("Ready. Reminders set on your phone"), Published ("Out. Add numbers after 48 hours"). All six share the width: no horizontal scroll. Hide the side panels for more room.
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
- [ ] Footer note: "Times are reminders. CDE does not post for you yet."
- [ ] Moving an item here moves it everywhere (publish kit, board meta, Next 7 days).

### 5. Piece (`/pieces/:id/:tab`)
Header: breadcrumb (Board / stage), title, a subtitle naming the format, outputs and key date with a **Posts** button, then the stages as a waterfall (Idea, Queued, Writing, Production, Editing, Scheduled, Published) with one primary button for the next step ("Start writing", "Start production", "Ready to schedule"). A done step can be clicked to go back; nothing is lost going back. Stages a format has no work for are skipped (an article has no Production or Editing).

**Posts** (a sheet, at any stage): every post the piece has, with when it goes out (editable) and Remove (not the last main post, not one another post links to, not one already out; Undo puts it back). "Add a post": another platform, a vertical cut (long videos), a teaser, or a cross-post (articles). A teaser goes out the day before and links to the main post; a vertical cut the day after; a cross-post two days after. New piece lets you pick its platforms, starting from the template.

Tabs depend on the piece: Research, Script (Draft for articles), Shot list (only if on), Edit (video only), Publish kit, Results. A photo post is photos and a caption, so photo pieces get Research, Photos, Publish kit and Results. Each opens at its stage (Script at Writing, Shot list at Production, Edit at Editing, Publish kit at Scheduled, Results at Published) and stays open after; later tabs show locked, with when they open. The board moves pieces one stage forward at a time, and back freely.

**Script tab**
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
- [ ] A banner: "CDE doesn't post for you yet. At each time your phone gets a reminder with the video and caption ready to copy."
- [ ] YouTube: title options with character counts, thumbnail concepts as sketches with a reason each, description with chapters built from script times, tags.
- [ ] Vertical cut: one card per platform (TikTok, Reels, Shorts), each with time, caption or title, cover text, hashtags and Copy. Captions differ by platform.
- [ ] LinkedIn: headline options and a "What people see in the feed" preview with the cut line, cover and paste format. Medium: title, subtitle, up to 5 tags, copy as HTML, link back to the original.
- [ ] Teaser rule: if an output links to one that isn't live yet, show the problem and the fix (reword as "out Friday at 7pm", plus a task to add the link later).
- [ ] After posting: tasks with due times (pin comment, reply to comments for the first hour, add a link, add 48-hour numbers).
- [ ] "Set N reminders" (primary). This sets each output's status to reminder-set, puts it on the phone's Today list, moves the piece to Scheduled, and adds the usual after-posting tasks.
- [ ] Each post has "I posted it" on desktop too. The piece counts as published once its main post is out.

**Results tab**
- [ ] 48-hour numbers per output: views, likes, saves, comments, follows. Typed in, or pasted as a screenshot (in phase 1 the screenshot is simulated: show an "agent read these numbers" receipt).
- [ ] "What's working": insights over the last 30 days, each naming the post count it's based on, with a small bar comparison and an action ("Plan more desk posts", "Schedule LinkedIn at 08:30").

### 6. Workspace (`/workspace/:tab`)
Tabs: Agent, Strategy, Research topics, Brand voice, Planning, Templates, Phone and footage.
- [ ] **Strategy:** pillars (name, description), guardrails the agent checks every brief against, and engagement patterns (name, why it works, rule).
- [ ] **Agent:** "Your Claude plan" / "API key". Signed-in state: "You signed in through Claude Code itself. CDE never sees your login." Sign out. Advanced (collapsed): show terminal tab, show tool count in status bar, the cde-mcp row, reset demo data, start empty.
- [ ] **Research topics:** a table (topic, where it looks, new this morning, Edit), add a topic in plain words with Suggest sources, suggested sources with Add/Skip, and how often to check sources.
- [ ] **Brand voice:** who it's for, how you sound (numbered rules), words you never use (removable tags). Drafted by the agent from 3 posts (caret).
- [ ] **Planning:** weekly hours, days off (tags plus "Add days off"), how long things take (format, time, spread over, based on N pieces or "Starting guess"), reading speed.
- [ ] **Templates:** template, platforms, script style (select), shot list on/off, times (estimated/off). "Each piece can still switch style."
- [ ] **Phone and footage:** paired phone, share sheet and voice notes and shoot lists toggles, the default footage folder (chosen with the folder picker).

### 7. Phone (`/m/*`, phone-width layout)
In phase 1 these are routes rendered at 390 px wide, sharing the same mock db.
- [ ] Capture: hold to talk (simulated), type an idea, recent captures with their state ("In your Inbox", "Waiting for your Mac").
- [ ] Share target (simulated): link preview, note, "Save to Inbox", and an honest note when the Mac is asleep.
- [ ] Shoot day: current shot card ("Filming now · 03, new clips go to this shot"), takes with Keep, Another take, Next shot. Then the shot list grouped by camera and screen recordings, showing kept takes. Tap any shot to film it next.
- [ ] Today / post reminder: platform, time, video saved, caption with Copy, cover text, "Open Instagram", "I posted it", "Remind me in 30 minutes".
- [ ] Shoot tab (`/m/shoot`): today's shoot, or the next one, opening `/m/shoot/:pieceId`; an empty state when nothing is scheduled to film.
- [ ] Bottom tabs: Capture, Shoot, Today. Hit targets at least 44 px.

## Out of scope in phase 1

Real Claude Code, MCP, web research, OAuth, Electron, SQLite, file system access (beyond listing the names, types and dates in a folder the user picks, in browsers that have a folder picker), transcription, video processing, real exports, posting APIs, account connections, sync, dark mode, multiple users.
