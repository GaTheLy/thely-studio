# CDE domain model and backend

`src/domain/types.ts` is the source of truth for types; this section is the readable summary. Collections are maps keyed by id (scripts by `pieceId`, results by `outputId`), so an undo patch can restore any row.

In the Mac app (Phase 2–3), Electron's main process owns the single SQLite database (`<userData>/cde.sqlite`, 15 tables including `agent_sessions`, managed via `better-sqlite3` and Drizzle migrations in `electron/main/db/`), exposes a token-protected 17-tool local HTTP API on `127.0.0.1` (port and token written to `<userData>/api.json` with mode `0600`), runs `cde-mcp` (`out/main/mcp.js`) + `ClaudeProvider` (`electron/main/agent/`) with per-thread session resume and strict MCP-only write guardrails, and reads/watches real Mac folders and writes exports to disk (`electron/main/files.ts`). User workspaces use the real Mac date; demo seed data keeps fixed `2026-12-12`. In the browser demo (`npm run dev`), the same store and scripted agent run in memory persisted to `localStorage`.

Types go in `src/domain/types.ts`. Rules go in `src/domain/*.ts` as pure functions with tests.

## Types

```ts
type ID = string;
type ISODate = string;      // "2026-12-18"
type ISODateTime = string;  // "2026-12-18T19:00"

type Format = 'long-video' | 'short' | 'article' | 'carousel' | 'photo';
type FormatFamily = 'video' | 'article' | 'photo';   // drives the colour
type Platform = 'youtube' | 'tiktok' | 'reels' | 'shorts' | 'instagram' | 'linkedin' | 'medium';
type Stage = 'queued' | 'writing' | 'production' | 'editing' | 'scheduled' | 'published';
type Author = 'user' | 'agent';

interface Piece {
  id: ID;
  title: string;
  format: Format;
  stage: Stage;
  targetDate?: ISODate;
  scriptStyle: 'doc' | 'two-column' | 'timed' | 'none';
  hasShotList: boolean;
  findIds: ID[];             // research attached
  createdBy: Author;
  topicId?: ID;              // the research topic it belongs to; insights group by it
  footageFolder?: string;
  ideaId: ID;                // the idea it was made from; every piece has one, an idea can have several
  shootKit?: string;         // shot list: what to bring on the shoot day
  footage?: { name; kind: 'video' | 'photo'; durationSec?; at }[];  // files in the footage folder, linked by name and never copied (seeded in phase 1, or listed from a folder the user picks; the desktop app reads it from disk)
  exports?: Partial<Record<'cut' | 'master' | 'vertical', { name; at }>>;  // a dropped file's name or a typed link
}

interface Output {           // one post on one platform
  id: ID;
  pieceId: ID;
  platform: Platform;
  kind: 'main' | 'vertical-cut' | 'teaser' | 'text-post' | 'crosspost';
  label: string;             // "LinkedIn teaser", "Vertical cut"
  scheduledAt?: ISODateTime;
  status: 'draft' | 'ready' | 'reminder-set' | 'posted';
  linksTo?: ID;              // another Output; must not go out before it
  title?: string;
  titleOptions?: string[];
  caption?: string;
  coverText?: string;
  hashtags?: string[];
  description?: string;
  tags?: string[];
  postedAt?: ISODateTime;    // set by "I posted it"
  cut?: { from: string; to: string };  // vertical cut range, e.g. 03:02 to 03:47
  subtitle?: string;                   // Medium
  thumbnails?: { id; text; why }[];    // YouTube thumbnail concepts; reasons are general advice
  userEdited?: ('title' | 'subtitle' | 'caption' | 'description' | 'coverText')[];  // typed by the user: the agent only suggests
  suggestion?: { id; field; text };
}

interface WorkBlock {        // shown outlined on the calendar
  id: ID;
  pieceId: ID;
  kind: 'shoot' | 'edit' | 'broll' | 'export-due' | 'target';
  date: ISODate;
  time?: string;             // "07:00"
  hours: number;             // counts toward capacity (0 for deadlines)
  label?: string;
}

interface Script {
  pieceId: ID;
  version: number;
  blocks: ScriptBlock[];
  hookOptions?: { id: ID; text: string; selected: boolean }[];
  versions?: { version: number; at: ISODateTime; blocks: ScriptBlock[] }[];  // earlier versions, kept each time the agent saves a draft
}

interface ScriptBlock {
  id: ID;
  section?: string;          // "Hook", "Intro"; a block with only a section is a heading
  audio: string;             // the spoken / written text
  visual?: string;           // two-column and timed styles; filming note in doc style
  time?: { value: string; pinned: boolean };   // "00:28"; unpinned = estimated
  author: Author;            // who wrote the current text
  userEdited: boolean;       // true once the user has typed in it, ever
  change?: { kind: 'insert' | 'delete'; by: 'agent'; version: number };  // tracked change, pending review
  suggestion?: { id: ID; text: string; by: 'agent' };                    // only way the agent touches userEdited blocks
  comments?: { id: ID; author: Author; text: string; sentToAgent: boolean }[];
}

interface Shot {
  id: ID;
  pieceId: ID;
  order: number;
  group?: string;            // "Camera", "Screen recordings"
  framing: 'close-up' | 'medium' | 'wide' | 'insert' | 'screen';
  line: string;              // script line it covers
  scriptBlockId?: ID;
  description: string;
  location: string;
  done: boolean;
  takes: Take[];
  userEdited: boolean;
  suggestion?: { id: ID; field: 'line' | 'description' | 'framing'; text: string };
}

interface Take { id: ID; clip: string; durationSec: number; kept: boolean; note?: string }

interface Topic { id: ID; name: string; shortName: string; sources: string[]; newToday: number }  // shortName: "Desk", for "Desk posts get 3x the saves"

interface Find {
  id: ID;
  topicId?: ID;
  kind: 'find' | 'brief';
  source: string;            // "r/WorkFromHome"
  title: string;
  url?: string;
  why: string;               // must be backed by data CDE has
  findings?: { text: string; sourceCount: number }[];   // briefs only
  sourceCount?: number;
  sources?: string[];        // briefs: where the findings came from (names and links, never pages)
  savedAt: ISODateTime;
}

interface PlanSlot {          // a slot the planner proposes; never stored (there is no Plan any more)
  id: ID;
  publishDate: ISODate;      // may fall after the week for long pieces
  format: Format;
  title: string;
  platforms: Platform[];
  hoursThisWeek: number;
  work: { kind: 'shoot' | 'edit' | 'export-due'; date: ISODate; hours: number }[];  // becomes WorkBlocks when the piece is made
  findIds: ID[];
  ideaId?: ID;               // the idea it would be made from
  extraOutputs?: { platform: Platform; kind: Output['kind']; label: string }[];
}

// An agent proposal lives in its chat message, not in a table. Nothing is made until the user approves.
interface ProposalRow extends Omit<PlanSlot, 'id'> {
  id: ID;
  ideaId: ID;
  ticked: boolean;           // unticked rows aren't made
  madeBefore: number;        // pieces the idea had when proposed; more at approval = made meanwhile, so skipped
  dayOff: boolean;           // the publish date is a day off (only when picked by hand)
  tooSoon?: boolean;         // a date picked by hand left no day for some of its work
}

interface WeekLoad { weekStart: ISODate; load: number; weekly: number } // a week's whole load: work already there plus what's placed

type ChatChoice =
  | { kind: 'proposal'; weekStart: ISODate; notes: string[]; rows: ProposalRow[]; resolved?: 'made' | 'dismissed'; made?: number }  // made: pieces actually made (stale rows are left)
  | { kind: 'overload'; ideaId: ID; request: PlanIdea; weeks: WeekLoad[]; options: PlacementOption[]; madeBefore: number; resolved?: string; made?: number }; // weeks: each week it touches; resolved = option id or 'dismissed'; made: 0 when it closed because its idea was made or removed meanwhile

interface Task {
  id: ID;
  pieceId: ID;
  outputId?: ID;
  title: string;
  due?: ISODateTime;
  done: boolean;
  blocks?: ID;               // a WorkBlock this task must finish before (slip detection)
  source?: { kind: 'script-line'; blockId: ID } | { kind: 'agent' } | { kind: 'user' };
}

interface Result {
  outputId: ID;
  enteredAt: ISODateTime;
  views?: number; likes?: number; saves?: number; comments?: number; follows?: number;
}

interface Insight {          // computed, not stored
  id: ID;
  title: string;             // "Desk posts get 3x the saves"
  basis: string;             // "5 desk posts, 9 others"
  bars: { label: string; value: number; strong: boolean }[];
  action?: { label: string; to: string };
}

interface Settings {
  studioName: string;
  weeklyHours: number;
  daysOff: ISODate[];
  readingWordsPerSecond: number;     // for estimated script times, default 2.6
  durations: Record<Format, { hours: number; spreadDays: number; basedOn: number | null }>; // null = starting guess
  templates: Record<Format, { scriptStyle: Piece['scriptStyle']; shotList: boolean; platforms: Platform[] }>;
  advanced: { showTerminal: boolean; showToolCount: boolean };
  phone: { paired: boolean; name?: string; lastSync?: ISODateTime };
  agent: { mode: 'plan' | 'api-key'; signedIn: boolean };   // CDE never sees the login; Claude Code handles it
  voice: { audience: string; rules: string[]; avoid: string[]; author: Author; basedOn: number | null };  // drafted from N posts, or null from first run
  firstRunDone: boolean;              // false on "Start empty"; the app opens first run until it's done or skipped
  footageFolder: string;
}

interface AgentChange {      // the receipt
  id: ID;
  at: ISODateTime;
  tool: string;              // "reschedule", "make_pieces"
  summary: string;           // "The morning routine that finally stuck"
  detail: string;            // "Thu 17 → Fri 18 Dec, 19:00"
  target?: { kind: 'piece' | 'output' | 'script' | 'shot' | 'task' | 'find' | 'idea'; id: ID };
  undo: Patch[];             // restores the state before this change
  undone: boolean;
}

interface Patch { table: TableName; id: ID; before: unknown | null; after?: unknown | null }  // before null = didn't exist, so undo deletes it; after = the row as the agent left it

interface ChatMessage {
  id: ID;
  thread: string;            // "ideas", "board", "idea:<id>", "piece:<id>"; the Mac's panel and the phone's Agent tab show the same threads
  role: 'user' | 'agent';
  text: string;
  changeIds: ID[];
  attachments?: { kind: 'brief' | 'progress'; id: ID }[];
  choice?: ChatChoice;       // a card put to the user (a proposal or an overload); nothing changes until they pick
  waiting?: true;            // sent while the Mac was asleep: shown as "Waiting for your Mac", answered when it wakes
  at: ISODateTime;
}

// Db = every table above, plus settings, changes and meta.
// meta: { version: 10; lastMorning?: ISODate; macAsleep?: boolean }
// macAsleep is the phone's "Mac asleep" demo state. It lives in the db so the Mac and phone windows agree; it is not a setting.
```

### Strategy and ideas (M4b; full types in `src/domain/types.ts`)

```ts
interface Strategy { pillars: Pillar[]; guardrails: string[]; patterns: EngagementPattern[] } // Settings.strategy
interface Pillar { id; name; description }
interface EngagementPattern { id; name; why; rule }                 // general advice, labelled so until Results back it
interface Idea {                                                    // the story; every piece belongs to one
  id; title; pillarId?; patternId?;
  notes: string;                                                    // the creator's own; the agent never writes here
  suggestedFormat?: Format;                                         // from the agent; pre-ticked at Make it
  fromPhone?: boolean;                                              // captured on the phone
  whyNow?: { text; source; at; findIds };                           // always from a find
  listIds; findIds; brief: IdeaBrief; createdBy; createdAt;
}
interface IdeaBrief { prep: { id; text; note?; url?; done }[]; sources: { id; title; note?; url? }[] }  // the idea's research, shared by its pieces: before you make it (open items become prep tasks), and sources
interface IdeaList { id; name; description?; createdBy; createdAt }
// Formats are picked at Make it, not stored on the idea. Piece.ideaId links a piece to its idea;
// what an idea became is derived from its pieces (piecesOf). PlanSlot.ideaId and PlanIdea.ideaId carry it through the planner.
```

## Derived rules (pure functions in `src/domain`)

- `familyOf(format)`: long-video and short are video, article is article, carousel and photo are photo.
- `calendarItems(range, db)`: every Output with `scheduledAt` in range (filled), plus every WorkBlock in range (outlined), plus days off. One item per output, never one per piece. Tasks are not calendar items. The phone's agenda uses the same items: `agendaRange(view, anchor)` (the Monday-to-Sunday week or the calendar month holding `anchor`), `stepAgenda(view, anchor, n)` (the first day of the previous or next one) and `agendaDays(range, db)` (every day in the range, empty ones too, with whether it's a day off and its posts and work).
- `committedHours(weekStart, db)`: hours of WorkBlocks in that week, plus remaining hours of pieces already targeted in that week (a piece with no blocks at all counts its format's full duration).
- `availableHours(weekStart, db)` = `settings.weeklyHours - committedHours`.
- `capacityLabel(planned, available)` returns "11 h planned · 12 h available". Over capacity is flagged so the meter can show the accent.
- `planWeek(db, today)`: next Monday, or the one after when next week already has less than half the weekly hours free (and says why).
- `proposePlan({ weekStart, ideas, taken?, ignoreCapacity? }, db, today)` (ideas carry their `findIds`; `taken` = slots already placed that week; `ignoreCapacity` = "Make it anyway"): chooses slots, skips days off, gives long pieces a shoot day and edit days that fit their `spreadDays` and avoid days off, pushes publish dates out when there isn't time, and stops adding when capacity is reached. Work that lands after the plan week (a long piece's edits) is checked against that week's hours too, counting work already there and what this proposal put there, and moves later when that week is full. It keeps one piece's work per day and one main post per day and leaves out an idea that won't fit (a note says why) before trying the next; only long pieces may go out after the week. Work splits: long video is a shoot (a third of the hours), `spreadDays - 2` edit days, then an export day, published the next open day; short video is a shoot then an edit; photo is one shoot; articles and carousels have no blocks and count by publish date. It returns the plan plus human notes explaining each move (`notes`, for the reply) and the week's facts alone (`weekNotes`: days off and existing commitments, for the proposal card). Unit test it: Christmas skipped, a long video pushed to 3 Jan with a shoot on Sat 26 and edits 28 to 30 (not 31), 11 of 12 hours.
- Ideas (`src/domain/ideas.ts`): `FORMAT_PLATFORMS` (where each format can go), `defaultPlatforms(db, format)` (the template's platforms that the format allows, else the first allowed one), `piecesOf(db, idea)` (by `piece.ideaId`, in the order made), `isMade(db, idea)` (something was made from it), `toMake(db)` (ideas with nothing made, newest reason first), `planOrder` (newest reason first), `toPlanIdea(idea, format, platforms)`, `siblings` ("1 of 3 from …"), and the handoff's parts: `prepTasks` (every open "before you make it" item, 2 days before) and `firstToBoard(db, idea)` (prep goes with the idea's first piece only).
- Item changes (`src/domain/items.ts`): `applyItemOp(items, op)` with `op` add (with `at`, for Undo) / edit / remove, and `applyResearchChange(brief, change)` for an idea's two research lists (`prep` and `sources`). Hand edits are sent as one change each and applied to the data as it is now, in the mock and optimistically in the cache, so quick edits and Undo never overwrite each other.
- Phone (`src/domain/phone.ts`): `shootGroups(db, pieceId)` (camera shots, then screen recordings, in order), `nextShot` (the first with no takes), `takeName(shot, taken)` (SC03_T2.mov, skipping names already in the footage folder, so Match by name finds the shot), `reminders(db, today)` (posts with a reminder set, today and the coming week, plus how many scheduled posts have none), `POST_APP` (where "Open …" goes) and `postVideo(piece, platform)` (the exported file a post goes out with). What the phone's tabs show, so its screens compute nothing themselves:
  - `needsYou(db, today)`: open agent choices, newest first (a proposal or an overload whose `choice` isn't resolved), then `slips()`. A choice carries its thread and message id; a slip its piece. A proposal reads "Fill my week: N pieces to approve", counting only ticked rows ("1 piece").
  - `daySchedule(db, day)`: one day's work blocks and posts with a reminder set (from `calendarItems`, in time order), its tasks due that day, done ones too (so a tick can be taken back), and whether it's a day off.
  - `threadTitle(db, thread)`: "Your week" (`board`), "Your ideas" (`ideas`), the idea's or piece's title, or "Removed idea" / "Removed piece". `threadContext(db, thread)` is the composer's "Context: …" line, worded as the Mac's panel words it.
  - `recentThreads(db, limit = 3)`: threads by their latest message, newest first (Pick up where you left off). Scripts carry no edit time, so pieces aren't listed.
  - `agentThreads(db, today)`: the Agent tab: threads with an open choice (with that choice's message), then the rest by latest message.
  - `ideaRows(db, list)`: the Ideas tab: ideas in a list ('all' for every one), newest first, with their lists' names and how many pieces each was made as. `recentCaptures(db)`: ideas captured on the phone, newest first.
  - `chatTargets(db, query)`: New chat's choices: ideas whose title matches, newest first, and every piece.
  - Routes: `isPhonePath(pathname)` (under `/m`; `useBase()` and `Sheet` use it), `phonePath(to)` (a Mac link on the phone, or undefined where the phone has no page, like Workspace), `threadPath(thread, changeId?)` and `caretPath(db, changeId, pieceId)` (a phone caret opens its receipt in the thread whose message holds it, or the piece's).
- Placement (`src/domain/placement.ts`): hours count in the week they're worked: `hoursByWeek(slot, db)` puts a slot's work by its dates (articles and carousels, which have no work days, by their publish date), and `weekLoads(slots, db)` gives each week they touch with its whole load (`WeekLoad`: work already there plus theirs). `placePiece(req, db, today, taken?)` suggests the first date a piece fits (slots already taken count by their own work dates); `placeAt(req, date, db, today)` takes a date picked by hand and puts its work days before it (a day off is flagged with `dayOff`; work with no day left before the date is dropped and flagged `tooSoon`); `checkPlacement(...)` checks every week the placement touches against the weekly hours (`weeks`, one `WeekLoad` each) and that there was time for its work (`noTime`: "There isn't time to shoot and edit before Mon 14."). It's ok only if both hold; if not, it offers the next date that fits, a short instead (when that fits), and "Make it anyway". Each consequence reads as the load of the weeks touched ("26 h of your 17 h that week.", or each week's load when there are several). Unit tests: a short on Mon 21 Dec (shoot and edit land in the full week of 14 Dec) and a long video on Tue 22 Dec are not ok; a short on Mon 14 Dec has no time to shoot.
- The handoff (`src/api/mock/handoff.ts`): `startPiece(tx, { ideaId, title?, format, platforms, extraOutputs?, publishDate?, findIds, createdBy })` makes one piece of an idea in Queued, with an empty script (the first draft is one request on the Script tab), its posts dated at each platform's default time, and the idea's prep tasks when it's the first piece. `makePieces(tx, ideaId, rows, createdBy)` runs `startPiece` per row and puts each row's work on the calendar as WorkBlocks (shoots at 07:00, exports due at 18:00). The user's `makeIt` and the agent's `make_pieces` both use it.
- `reworkSlot(slot, weekStart, db, today)`: for a date picked by hand (`placeAt`), its work goes on the open days before the publish date; `tooSoon` when some of it had no day left after today.
- `linkOrderProblems(outputs, tasks)`: outputs whose `linksTo` target is scheduled later. Suggest a fix: reword plus a task at the target's time. A problem with that task already open counts as handled.
- `estimateTimes(blocks, wps)`: fills unpinned times from word counts. Pinned times stay, and later estimates continue from them.
- Stages (`src/domain/board.ts`): `stageFlow(piece)` (the waterfall for its format: no script, no Writing; no shot list, no Production; not a video, no Editing), `nextStage`, `canMoveStage` (one step forward, any step back; the mock's `moveStage` refuses anything else), `TAB_OPENS` and `openTabs` (each tab opens at a stage and stays open), `defaultTab` (the newest open tab).
- Scripts (`src/domain/script.ts`): `wordDiff` (removed and added words, or the old line whole then the new when they share little), `scriptRows` (a cut line followed by its replacement is one row, a rewrite),  `hookBlock` (the first line under a "Hook" heading, else the first line), `tighten` (the scripted agent's rewrite: cuts filler words and soft openers; null when there's nothing to cut), `promiseTask` (a line promising something after posting, like "in the pinned comment", names its task), `shotsFromNotes` (one shot per filming note without a shot, with a framing and group read from the note), `reviewSummary` ("rewrote 4 and cut 2 in v3"), `beforeChanges` and `afterChanges` (the script without the pending rewrite, and with it accepted). Switching style never changes blocks; each style only shows them differently.
- Posts (`src/domain/outputs.ts`): `addableKinds` (by format), `platformsFor`, `outputLabel`, `newOutput` (named and dated from the main post: a teaser the day before and linked, a vertical cut the day after, a cross-post two days after), `cantRemove` (one another post links to, the last main post, one already out).
- Footage (`src/domain/footage.ts`): `unlinkedFiles` (folder files no shot links to yet), `shotNumberIn` (SC03_T2.mov → 3), `matchFiles` (videos by name; photos fill empty frames in the order taken), `folderSummary`, `fileKind` (video or photo by extension). A take is a link to one of these files.
- Edit (`src/domain/edit.ts`): `brollRows` (the B-roll group's shots, else all, with where each goes from its line's time and the kept take), `exportSlots` (latest cut, 16:9 master for YouTube, 9:16 cut for vertical posts) and `brollCsv` (the hand-off: the B-roll list as a CSV).
- Publish (`src/domain/publish.ts`): `chapters` (YouTube chapters from script headings and times, the first at 00:00), `feedPreview` (LinkedIn's cut at about 210 characters, on a word), `mediumHtml`, `afterPostingTasks` (reply for the first hour at the main post's time, 48-hour numbers two days later; not added twice), `draftCaption` (the scripted agent's caption per platform), `thumbnailIdeas` and `simulatedResult` (deterministic numbers for the simulated screenshot).
- Workspace (`src/domain/workspace.ts`): `applyScriptChoice` (first run's "How do you write scripts?" sets the long-video and short templates; articles and photos keep theirs), `suggestSources` (scripted public sources by topic, with an honest fallback), `shortNameOf`, `voiceFromAnswers` (three words become a rule; a pasted sample sets sentence length; the creator's own), `AGENT_TOOLS` (the tool names; the status bar and the cde-mcp row count them).
- `slips(db, today)`: overdue tasks whose `blocks` WorkBlock is still ahead. Each comes with option builders (film on the next free morning, use stock, move the piece and its outputs). `slipFor(db, today, pieceId)` is one piece's slip: the Mac's Edit tab and the top of the phone's piece page show its options from the same panel, and both resolve it with `resolveSlip`.
- Changes (`src/domain/changes.ts`): `changedToday(db, today)` (what gets the accent caret, mapped to its receipt), `changePath(change, db, phone)` (where a receipt's Open goes: the thing it changed; with `phone`, the phone's routes, a piece's tab as `?tab=`).
- `insights(db, today)` (last 30 days): needs at least 5 outputs with results, otherwise returns an empty state. Each insight carries its basis.
- `boardColumns(pieces, outputs, today)` (Published shows the last 7 days; older pieces stay in Results), `pieceTabs(piece)` (which tabs to show), `defaultTab(piece)` (the tab a card opens on), `outputsLabel(outputs)` ("YouTube, plus a vertical cut and a LinkedIn teaser").

## CdeApi (`src/api/types.ts`)

Group the methods by area. Everything is async. Suggested surface:

```ts
interface CdeApi {
  // reads
  getSnapshot(): Promise<Db>;                       // simplest for phase 1; hooks select from it
  getThread(thread: string): Promise<ChatMessage[]>;
  // user writes (no receipts)
  updatePiece(id: ID, patch: Partial<Piece>): Promise<void>;
  moveStage(id: ID, stage: Stage): Promise<void>;
  updateOutput(id: ID, patch: Partial<Output>): Promise<void>;     // text fields typed in become userEdited
  resolveOutputSuggestion(outputId: ID, accept: boolean): Promise<void>;
  addTask(pieceId: ID, title: string, due?: ISODateTime): Promise<ID>;
  addOutput(pieceId: ID, output: Partial<Output> & { platform; kind }): Promise<ID>;   // the user's own add_output
  removeOutput(id: ID): Promise<void>;                                                 // refused when cantRemove says why
  moveOutput(id: ID, to: ISODateTime | null): Promise<void>;           // calendar drag; null = back to the tray
  moveBlock(id: ID, date: ISODate, time?: string | null): Promise<void>;  // time: dropped at an hour; null: untimed again
  updateScriptBlock(pieceId: ID, blockId: ID, patch: Partial<ScriptBlock>): Promise<void>;  // sets userEdited
  insertScriptBlock(pieceId: ID, afterId: ID | null, block?: Partial<ScriptBlock>): Promise<ID>;
  deleteScriptBlock(pieceId: ID, blockId: ID): Promise<void>;
  setScriptStyle(pieceId: ID, style: Piece['scriptStyle']): Promise<void>;
  resolveSuggestion(kind: 'script' | 'shot', id: ID, accept: boolean): Promise<void>;
  reviewChanges(pieceId: ID, accept: boolean, ids?: ID[]): Promise<void>;   // all pending changes, or one line's (ids)
  replaceScriptBlocks(pieceId: ID, blocks: ScriptBlock[]): Promise<void>;   // deleting several lines, and its Undo
  restoreVersion(pieceId: ID, version: number): Promise<void>;              // brings it back as a new version; the current is kept
  reorderScriptBlocks(pieceId: ID, ids: ID[]): Promise<void>;
  addComment(pieceId: ID, blockId: ID, text: string, lines?: ID[]): Promise<ID>;   // lines: a comment on a selection
  removeComment(pieceId: ID, blockId: ID, commentId: ID): Promise<void>;
  pickScriptHook(pieceId: ID, optionId: ID): Promise<void>;       // writes the option into the hook line, as the user's text
  sendComment(pieceId: ID, blockId: ID, commentId: ID): Promise<void>;  // the agent replies with suggest_edit on that line
  makeShotList(pieceId: ID): Promise<AgentChange>;                // runs set_shot_list on filming notes
  fixLinkOrder(outputId: ID): Promise<AgentChange>;               // the teaser fix: reword plus a link task (save_draft)
  readScreenshot(pieceId: ID): Promise<AgentChange>;              // simulated: the agent reads 48-hour numbers (enter_results)
  upsertShot(shot: Partial<Shot> & { pieceId: ID }): Promise<ID>;
  reorderShots(pieceId: ID, ids: ID[]): Promise<void>;
  deleteShot(id: ID): Promise<void>;
  linkClip(shotId: ID, fileName: string): Promise<void>;   // a take that links a folder file; nothing is copied
  unlinkTake(shotId: ID, takeId: ID): Promise<void>;       // the file stays in the folder
  matchFiles(pieceId: ID): Promise<number>;                // Match by name (videos) or Fill in order (photos)
  chooseFolder(kind: 'video' | 'photo'): Promise<{ name; files } | null>;  // the system folder picker; lists names, types and dates, copies nothing
  keepTake(shotId: ID, takeId: ID): Promise<void>;
  // ideas (user writes)
  createIdea({ title, pillarId?, notes?, fromFindId?, findIds?, suggestedFormat?, fromPhone? }): Promise<ID>;  // fromFindId fills why now
  updateIdea(id, { title?, pillarId?, patternId?, notes?, suggestedFormat? }): Promise<void>;
  editResearch(ideaId, change: ResearchChange): Promise<void>;  // one line of the idea's research added, edited, ticked or removed, applied to the research as it is now
  setIdeaLists(ideaId, listIds): Promise<void>;
  createList(name): Promise<ID>;
  removeList(id): Promise<RemovedList>;            // takes the list off its ideas; the ideas stay
  restoreList(removed: RemovedList): Promise<void>; // Remove list's Undo: the list goes back onto its ideas as they are now (edits since stay; a removed idea stays removed)
  editThumbnails(outputId, op: ItemOp<Concept>): Promise<void>;  // one thumbnail concept added, edited or removed by hand
  makeIt({ ideaId, pieces: { format, platforms, publishDate }[] }): Promise<ID[]>;  // Make it: placeAt per row, then makePieces; refuses no pieces, no platforms, or a platform outside FORMAT_PLATFORMS ("An article can't go to TikTok.")
  removePieces(ids: ID[]): Promise<RemovedRows>;   // pieces plus their outputs, blocks, tasks, scripts, shots, results; refused if a post is already out
  removeIdea(id: ID): Promise<RemovedRows>;        // only while nothing is made from it
  restoreRows(rows: RemovedRows): Promise<void>;   // the Undo for a removal
  recordTake(shotId): Promise<ID>;                 // phone: a take filmed for a shot (simulated); its clip joins the piece's footage, named for Match by name
  saveFind({ url, note? }): Promise<ID>;           // phone: a link from the share sheet, saved to Finds with the note as its title
  setReminders(pieceId: ID): Promise<void>;
  markPosted(outputId: ID): Promise<void>;
  enterResult(r: Result): Promise<void>;
  toggleTask(id: ID): Promise<void>;
  resolveSlip(slipId: string, optionId: string): Promise<AgentChange>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  upsertTopic(topic: Partial<Topic> & { name: string }): Promise<ID>;
  deleteTopic(id: ID): Promise<void>;
  finishFirstRun(answers: FirstRunAnswers | null): Promise<void>;  // one write: templates, voice, hours, days off, durations, a topic; null = Skip for now
  // agent
  sendMessage(thread: string, text: string): Promise<void>;   // the reply arrives via subscribe; while the Mac is asleep the message is saved as waiting and gets no reply
  setMacAsleep(asleep: boolean): Promise<void>;                // phone demo: sets meta.macAsleep; waking answers the waiting messages in order, oldest first
  chooseOption(messageId: ID, optionId: 'make' | 'dismissed' | PlacementOption['id']): Promise<void>; // answer a card: a proposal's "make", an overload's option, or "dismissed" (Not now)
  updateProposalRow(messageId: ID, rowId: ID, patch: { ticked?; publishDate?; format? }): Promise<void>;  // user write, no receipt; refused once the card is answered
  stopAgent(thread: string): Promise<void>;                     // Stop during research; nothing half-done is saved
  undoChange(id: ID): Promise<void>;
  subscribe(listener: (event: DbEvent) => void): () => void;  // hooks invalidate queries on events
  // dev
  resetDemo(mode: 'seed' | 'empty'): Promise<void>;
}
```

`RemovedRows = { [T in TableName]?: Tables[T][] }`: the rows a removal took out, as they were. Removals are user writes (no receipt); the toast's Undo calls `restoreRows`. A list is the exception: `RemovedList = { list, ideaIds }`, and Undo calls `restoreList`, which never puts back an older copy of an idea.

## Agent tools (the mock implements these; the real cde-mcp will later expose the same names)

Each one that changes the db records an `AgentChange` with undo patches and returns a summary. Two don't change anything, so they record no receipt: `propose_plan` (its proposal lives in the chat message) and `get_analytics` (read-only).

| Tool | Effect |
|---|---|
| `research_topic` | Creates a brief (Find kind brief) with findings and source counts |
| `save_find` | Adds a find to Finds |
| `propose_plan` | Writes nothing and records no receipt: proposes pieces (a week from Fill my week, or one idea) as a card in the chat message, for the user to edit and approve |
| `make_pieces` | Only after the user approves the agent's proposal: each row (one piece of an idea) goes through the handoff (`makePieces`): a Piece in Queued linked to its idea, an empty script, posts dated, prep tasks once per idea, its WorkBlocks. One receipt for all of them |
| `suggest_ideas` | Turns this morning's finds into an idea list, each with why now, a pillar where one fits, a general pattern, a suggested format and empty notes. Also adds one idea the user asked for ("Add a desk tour video"; summary "1 idea") |
| `write_brief` | Adds sources and "before you make it" items ("Read …") to the idea's research |
| `create_content` | Creates a Piece (the agent can create pieces only from a proposal the user approved or an explicit user request) |
| `add_output` | Adds an Output to a piece (a teaser, a vertical cut, a cross-post) |
| `reschedule` | Moves an Output or WorkBlock; refuses days off unless the user said so |
| `save_draft` | Writes script blocks as tracked changes on blocks the user hasn't edited |
| `suggest_edit` | Attaches a suggestion to a block or shot (always used for user-edited content) |
| `propose_variations` | Hook options, titles, thumbnails, headlines |
| `set_shot_list` | Creates shots from a script or from doc filming notes |
| `set_cut_list` | Marks a vertical cut range |
| `add_task` | After-posting and production tasks |
| `enter_results` | Types in 48-hour numbers read from a screenshot the user pasted (simulated in phase 1) |
| `get_analytics` | Read-only; produces insights from entered results (no undo) |

## Mock agent behaviour (`src/api/mock/agent.ts`)

Scripted and deterministic. It replies after 600 to 1200 ms and streams text in a few chunks. Recognised intents (case-insensitive, by context):

- Ideas, "research:" prefix: emits progress events (pages read, sources ticking; never stored), then `research_topic` and a short answer with the brief attached. Stop ends it with "Stopped after N pages. Nothing was saved." Briefs are scripted per topic (four-day week, desks) with an honest general fallback.
- Ideas, "Tell me about \"<find>\"" (Talk about this): says only what CDE has (source, topic, public count) and offers research.
- Ideas, "Fill my week" / "Plan next week" / "Plan my week" / "What should I post": runs the planner (`proposePlan`) over the ideas with nothing made yet (`toMake`, each with its suggested format, else a short, and `defaultPlatforms`) for the week `planWeek` picks, and replies with a proposal card and no receipt: "This is for the week of Mon 21 Dec. 4 pieces and 7 posts, 11 h of the 12 h you have left. ‹notes, left-out ideas folded into one› Untick or change anything, then Make 4." The card's `notes` are the week's facts (days off, existing commitments). With an empty bank it says so and offers ideas from finds. "Plan … around this" (a brief's button) does the same with the newest brief added to the first row's finds.
- Ideas, "Add a desk tour video [on Wednesday]" (it needs a format word: short, video, article, carousel, photo, post…, so "Add it anyway" isn't an idea): `suggest_ideas` makes the idea (receipt, "1 idea"), then one piece of it is placed: on the day named (`placeAt`), else the first date that fits (`placePiece`). If `checkPlacement` says a week it touches can't hold it, or there isn't time for its work, the card is an overload with a meter for each week it touches and its choices (the next date that fits, a short instead, make it anyway), and nothing is made until one is picked: "As a short out Mon 21 Dec, it doesn't fit. The week of Mon 14 Dec would have 27 h of your 17 h with it. So I haven't made it. Pick what you'd like:". Otherwise a one-row proposal, with the load of each week it touches ("The week of Mon 21 Dec would have 7 h of your 17 h with it.").
- Ideas, 'Make "‹idea title›" a short [for Thursday]': the same one-row proposal (or overload) for an idea already in the bank. No receipt; nothing is made yet.
- Proposal card, row edits (`updateProposalRow`): untick or tick, a new date (work days redone with `placeAt`, a row with too little time flagged `tooSoon`), a new format (platforms reset with `defaultPlatforms`). User writes, no receipt. The card shows each row's hours and a meter for each week the ticked rows touch (`weekLoads`), worked out again after every edit.
- Proposal card, Make: `make_pieces` on the ticked rows, one receipt: "Made 4 pieces and 7 posts." A row whose idea was made by hand meanwhile (more pieces than `madeBefore`) or removed is skipped and said so ('"…" was already made, so I left it.'). Nothing ticked: "Tick at least one piece, or choose Not now." and the card stays open. Not now: "Okay. Nothing was made." Overload card: the option's placement goes through `make_pieces`, with the same rule: if its idea was made by hand (more pieces than its `madeBefore`) or removed since, nothing is made, the same note says so with "Nothing was made.", and the card closes (with `made: 0`, so it reads "Nothing was made.").
- Piece, "tighten" / "rewrite": `save_draft` on non-user-edited blocks (old line struck, new line added, in a new version; the previous version is kept), `suggest_edit` on user-edited ones. Shots covering a rewritten line get a suggestion. While a rewrite waits for review it doesn't start another.
- Piece, "hook": `propose_variations`, options under the hook line with the current one first and picked.
- Piece, "don't rewrite" / "just read": `suggest_edit` only, at most one suggestion, with a reply saying nothing else changed.
- Piece, "shot list": `set_shot_list` from filming notes.
- A comment sent from a line: `suggest_edit` on that line (scripted for the seed comment, using the 62 meetings the script already states), or an honest reply that it can't tell what to change.
- After the user saves a line that promises something after posting: `add_task` at the main post's time, with a receipt in the piece thread.
- Piece, "thumbnail" / "caption": `propose_variations` (three concepts on the YouTube post) / `save_draft` on outputs (captions that differ by platform; a field the user typed in gets a suggestion instead).
- Agent changes started from a button (resolving a slip, Make a shot list, the teaser fix, reading a screenshot) post a short message with the receipt in the piece's conversation.
- Board or Calendar, "move … to …": `reschedule`. If the target day is off, ask first.
- Anything else: a short honest reply: "In the demo I can research, plan, rewrite, suggest and reschedule. Try 'Research: …' or 'Fill my week'."

Each morning (on app load, when the mock date's morning hasn't been processed yet) the agent runs `slips()` and posts any slip to the relevant piece thread and to the board thread: '"‹task›" is overdue, and it blocks ‹day› for "‹piece›". I've listed your options on its page. Nothing changes until you pick one.' The options are on the piece page on both devices.

Mac asleep (phone demo): `sendMessage` while `meta.macAsleep` is set saves the user's message with `waiting: true` and doesn't start a reply. `setMacAsleep(false)` clears the flag, then takes the waiting messages oldest first: it clears each one's `waiting` and runs the reply to it, one at a time. Before each it reads the db again, so putting the Mac back to sleep stops the loop, and a message already answered (by another wake) is skipped. The same loop runs once at start-up if the Mac is awake and messages are waiting. While asleep, `chooseOption`, `resolveSlip` and `sendComment` throw "Your Mac is asleep. Wake it to do this."

## Seed data: "Mira's studio", today is Sat 12 Dec 2026

Settings: 17 h a week; days off 25 Dec, 31 Dec, 1 Jan; durations: short 3 h over 2 days (based on 8), long video 12 h over 5 to 7 days (based on 4), article 2 h (based on 11), carousel 2 h (based on 3), photo 1 h over 1 day (based on 1).

Templates (each piece can still switch):

| Format | Script style | Shot list | Times | Platforms |
|---|---|---|---|---|
| long-video | timed | on | estimated | youtube |
| short | doc | on | estimated | tiktok, reels, shorts |
| article | doc | off | off | linkedin |
| carousel | doc | off | off | instagram, linkedin |
| photo | none | on (frames) | off | instagram |

Topics: Remote work habits; Desks on a budget; Focus and attention; Calendar and note tools.

Finds this morning (21 total; show 3): "People who tried a four-day week, and what changed" (r/WorkFromHome, "In Remote work habits, one of your topics · 400 upvotes in a day"); "A desk under $300 that doesn't look cheap" (r/battlestations, "Your desk posts got 3x the saves of everything else this month"); "Calendar apps add automatic scheduling" (The Verge, "New in Calendar and note tools, one of your topics").

Ideas: six from this morning's finds, in the list "This week's ideas", each with empty notes and a suggested format (the desk idea suggests a carousel and has the note "Could also be a 60-second short of the same desk."). Each board and history piece also has the idea it came from (`idea-<slug>`, same title). There are no plans.

Pieces (11):
- Queued: "Why I stopped batch-filming on Sundays" (article, LinkedIn, target Wed 16); "My three-tab browser rule" (short, TikTok/Reels/Shorts, target Thu 17, Doc-style script).
- Writing: "I tested 4 AI note-takers for a month" (long video, YouTube plus a vertical cut, Timed script v3 with pending agent changes and a comment, target Tue 22); "What a year of posting daily taught me" (article, LinkedIn then Medium, 1,240 words); "Notion vs Obsidian, after three years" (article, Medium, outline).
- Production: "One shortcut that saves me an hour a week" (short, TikTok/Reels/Shorts, 9 shots, shoot Mon 14, 2 shot, shot 01 has 4 takes with take 3 kept, shot 08's line creates a pin-comment task); "Desk setup, before and after" (photo, Instagram, 12 frames, target Mon 28).
- Editing: "The morning routine that finally stuck" (long video: YouTube Fri 18 19:00; vertical cut 3:02 to 3:47 to TikTok Sat 19 12:00, Reels Sat 19 12:00, Shorts Sat 19 18:00; LinkedIn teaser Thu 17 08:30, worded "out Friday", with a task to add the link Fri 18 19:00; 2 B-roll shots not filmed, a B-roll task Fri 11 07:00 (with its B-roll block that day) that blocks export-due Thu 17, so on Sat 12 it has slipped and the slip shows on load).
- Scheduled: "3 subscriptions I cancelled this year" (article, LinkedIn Tue 15 08:30).
- Published: "My 2026 desk tour" (photo, Instagram, Wed 9 Dec, results entered); "Why my phone is grey all day" (short, TikTok/Reels/Shorts Thu 10, results entered for TikTok and Reels, Shorts empty, the pin-comment task still open).

Past results: enough published outputs across November and early December (at least 14) for the three insights: desk posts get 3x the saves (5 desk, 9 others); Reels gets the saves, TikTok gets the views (4 vertical videos); LinkedIn before 9:00 gets twice the comments (6 vs 5).

Agent changes today: 3 (a reschedule of the morning routine from Thu 17 to Fri 18, an add_output for the LinkedIn teaser, a save_draft of the teaser).

## Phase 1 implementation notes

- `CdeApi.today()` gives screens the date to treat as today (fixed at Sat 12 Dec in the mock). Screens never read the system clock.
- Undo restores each touched row exactly. It refuses while a later, not-undone change touched the same rows, and names that change. It also refuses when a row the change modified has since been removed by the user ("Something this changed has since been removed, so it can't be undone."), so it never half-restores a removed piece or idea. And it refuses to take away an idea it made once a piece has been made from it, by the agent or by hand ("Something was made from this idea since, so it can't be undone."), so no piece is left without its idea. Last, it refuses when the user has changed any row the change touched since the agent left it (each patch records `after`): "You've changed this since, so Undo would lose your edits. Change or remove it by hand instead." So an agent's Undo never throws away the user's own edits; they can still change or remove the thing by hand, with its own Undo.
- Chat messages are conversation, not data, so they carry no AgentChange of their own; the changes they mention do.
- A failed write rolls back every row it touched.
- Long video `spreadDays` is 5 (the "5 to 7 days" in the seed is a range; the planner needs one number).
- The seed's history (12 pieces from 13 Nov to 4 Dec, plus this week's two) is what backs the three insights.
- The 1,240-word draft of "What a year of posting daily taught me" is in `seed/articleDraft.ts`. The note-takers script keeps v1 and v2 as earlier versions.
- User moves (calendar, board strip, board columns) are user writes: no receipt, but a toast with Undo that writes the old value back. `outputMoveEffects` in `src/domain/moves.ts` decides what else moves with an output (its piece's target date when it's the main post), for both the user and the agent's `reschedule`.
- The mock agent understands "move <piece or post> to <day> [at <time>]" on the board and calendar thread. It asks before using a day off, and after a move it points out any teaser that now goes out first, offering to reword or move it without changing anything.
- Ideas, thread `idea:<id>`: "research" runs research and adds its sources and three "Read …" items to "before you make it". Asked for a hook, script, caption or draft, it says those are written on the piece once it's made.
- Piece, "write a first draft" (or "outline", "draft the script"): `save_draft` with the starter script, only while the script is empty; otherwise it says it won't write over the lines there.
- Ideas bank thread: "Give me ideas" runs `suggest_ideas`.
- The db's stored shape is version 10 (`cde.db.v10`; v10 merged an idea's reading and needs into one "before you make it" list and dropped sequel angles; v9 removed plans and ideas' formats and gave ideas notes; v8 removed the per-format brief; v7 gave ideas formats and every piece an idea; footage folders came in v5, v6 dropped the editor setting; M5 added script versions, the article draft and the shot list's kit; M7 added the voice, agent, research and first-run settings); older saved data is replaced by the seed.
- Saved data with the current version but an older shape (from while the app was being changed) is replaced by the seed on load, instead of crashing a screen. For v10 that includes a `plans` table, or an idea with `formats`, without string `notes`, or without `brief.prep`.
- "Reset demo data" and "Start empty" wait for the fresh data before moving on, so first run never opens with the old studio's settings.
- Mac and phone windows stay in step: the store listens for the browser's `storage` event on its key (fired only in the other windows, never the one that saved), reloads the saved db and emits a `changed` event, so the hooks refetch. Saved data that isn't valid is ignored. Every write and undo also starts from the latest saved db (unless its own last save failed), so two windows writing within milliseconds both keep their write.
- `?reset=1` resets the demo data on any address, `/m` included, before anything renders, then drops the parameter from the address.
- `Piece.shootKit` is the shot list's "Kit" field. Its day is the shoot work block; its location and order are derived from the shots.
