# CDE domain model and mock backend

`src/domain/types.ts` is the source of truth for types; this section is the readable summary. Collections are maps keyed by id (scripts by `pieceId`, results by `outputId`), so an undo patch can restore any row.

This is the shape of the data, the rules computed from it, and how the mock backend and mock agent behave. Types go in `src/domain/types.ts`. Rules go in `src/domain/*.ts` as pure functions with tests.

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
  planId?: ID;               // set when it came from an approved plan
  findIds: ID[];             // research attached
  createdBy: Author;
  topicId?: ID;              // the research topic it belongs to; insights group by it
  footageFolder?: string;
  ideaId?: ID;               // the idea it grew from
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

interface Plan {
  id: ID;
  status: 'draft' | 'approved' | 'discarded';
  weekStart: ISODate;        // Monday
  version: number;
  slots: PlanSlot[];
  notes: string[];           // "Fri 25 kept free, it's a day off"
}

interface PlanSlot {
  id: ID;
  publishDate: ISODate;      // may fall after the week for long pieces
  format: Format;
  title: string;
  platforms: Platform[];
  hoursThisWeek: number;
  work: { kind: 'shoot' | 'edit' | 'export-due'; date: ISODate; hours: number }[];  // becomes WorkBlocks on approval
  findIds: ID[];
  extraOutputs?: { platform: Platform; kind: Output['kind']; label: string }[];
}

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
  templates: Record<Format, { scriptStyle: Piece['scriptStyle']; shotList: boolean; times: 'estimated' | 'off'; platforms: Platform[] }>;
  advanced: { showTerminal: boolean; showToolCount: boolean };
  phone: { paired: boolean; name?: string; lastSync?: ISODateTime; features: { share: boolean; voiceNotes: boolean; shootLists: boolean } };
  agent: { mode: 'plan' | 'api-key'; signedIn: boolean };   // CDE never sees the login; Claude Code handles it
  voice: { audience: string; rules: string[]; avoid: string[]; author: Author; basedOn: number | null };  // drafted from N posts, or null from first run
  researchEvery: 'morning' | 'twice' | 'weekly';
  firstRunDone: boolean;              // false on "Start empty"; the app opens first run until it's done or skipped
  footageFolder: string;
}

interface AgentChange {      // the receipt
  id: ID;
  at: ISODateTime;
  tool: string;              // "reschedule", "queue_plan"
  summary: string;           // "The morning routine that finally stuck"
  detail: string;            // "Thu 17 → Fri 18 Dec, 19:00"
  target?: { kind: 'piece' | 'output' | 'plan' | 'script' | 'shot' | 'task'; id: ID };
  undo: Patch[];             // restores the state before this change
  undone: boolean;
}

interface Patch { table: TableName; id: ID; before: unknown | null }  // null = didn't exist, so undo deletes it

interface ChatMessage {
  id: ID;
  thread: string;            // "ideas", "board", "piece:<id>"
  role: 'user' | 'agent';
  text: string;
  changeIds: ID[];
  attachments?: { kind: 'brief' | 'progress'; id: ID }[];
  choice?: ChatChoice;       // a decision put to the user (overload); nothing changes until they pick
  at: ISODateTime;
}
```

### Strategy and ideas (M4b; full types in `src/domain/types.ts`)

```ts
interface Strategy { pillars: Pillar[]; guardrails: string[]; patterns: EngagementPattern[] } // Settings.strategy
interface Pillar { id; name; description }
interface EngagementPattern { id; name; why; rule }                 // general advice, labelled so until Results back it
interface Idea {                                                    // the story; every piece belongs to one
  id; title; pillarId?; patternId?;
  whyNow?: { text; source; at; findIds };                           // always from a find
  formats: IdeaFormat[];                                            // the ways it'll be told
  listIds; findIds; brief: IdeaBrief; createdBy; createdAt;
}
interface IdeaFormat {                                              // one format; becomes one piece
  id; format; platforms;                                            // platforms: only ones the format can go to (FORMAT_PLATFORMS)
  brief: { fields: Partial<Record<BriefKey, { text; author; userEdited; suggestion? }>>; hookOptions? };  // like script blocks: edited = suggest only
  pieceId?; startedAt?;                                             // set at the handoff; the brief stops feeding the piece then
}
interface IdeaBrief { sources; learnFrom: { title; why; done }[]; needs: { text; done }[]; sequels }  // the idea's research, shared by its formats
interface IdeaList { id; name; description?; createdBy; createdAt }
// Piece.ideaId + Piece.ideaFormatId, PlanSlot.ideaId + ideaFormatId, PlanIdea.ideaId + ideaFormatId link them.
```

Brief fields by format: long video = hook, main content, thumbnail, B-roll ideas, close, caption; short = hook, main content, B-roll ideas, close, caption; article = hook, outline, main content, close, caption; carousel = hook, main content, slides, close, caption; photo = hook, visual, caption.

## Derived rules (pure functions in `src/domain`)

- `familyOf(format)`: long-video and short are video, article is article, carousel and photo are photo.
- `calendarItems(range, db)`: every Output with `scheduledAt` in range (filled), plus every WorkBlock in range (outlined), plus days off. One item per output, never one per piece.
- `committedHours(weekStart, db)`: hours of WorkBlocks in that week, plus remaining hours of pieces already targeted in that week (a piece with no blocks at all counts its format's full duration).
- `availableHours(weekStart, db)` = `settings.weeklyHours - committedHours`.
- `capacityLabel(planned, available)` returns "11 h planned · 12 h available". Over capacity is flagged so the meter can show the accent.
- `planWeek(db, today)`: next Monday, or the one after when next week already has less than half the weekly hours free (and says why).
- `proposePlan({ weekStart, ideas, taken?, ignoreCapacity? }, db, today)` (ideas carry their `findIds`; `taken` = slots already in the plan; `ignoreCapacity` = "Add it anyway"): chooses slots, skips days off, gives long pieces a shoot day and edit days that fit their `spreadDays` and avoid days off, pushes publish dates out when there isn't time, and stops adding when capacity is reached. It keeps one piece's work per day and one main post per day and leaves out an idea that won't fit (a note says why) before trying the next; only long pieces may go out after the week. Work splits: long video is a shoot (a third of the hours), `spreadDays - 2` edit days, then an export day, published the next open day; short video is a shoot then an edit; photo is one shoot; articles and carousels have no blocks and count by publish date. It returns the plan plus human notes explaining each move (`notes`, for the reply) and the week's facts alone (`weekNotes`: days off and existing commitments, for the tray). Unit test it: Christmas skipped, a long video pushed to 3 Jan with a shoot on Sat 26 and edits 28 to 30 (not 31), 11 of 12 hours.
- `checkOverload(plan, change, db, today)`: returns `{ ok, added, plannedAfter, available, options }`. `added` is what the idea adds this week as the planner would place it (a long video mostly lands next week). Options are the ones that fit (a short instead, swapping out the last idea) plus always "Add it anyway".
- Ideas (`src/domain/ideas.ts`): `briefFields(format)`, `FORMAT_PLATFORMS` (where each format can go), `briefProgress(format)`, `formatState` (bank, in a draft plan, or a piece), `openFormats`, `fullyMade`, `piecesOf`, `siblings` ("1 of 3 from …"), `inPlan` (nothing left to plan), `planOrder` (newest reason first), `toPlanIdea(idea, format)`, `bankCandidates`, and the handoff's parts: `scriptFromBrief` (hook, outline as headings, main content in paragraphs, close; each line keeps its brief field's author, so what the user wrote stays theirs), `captionFromBrief`, `prepTasks` (open reading 3 days before, open Needs 2 days before) and `firstToBoard` (prep goes with the idea's first piece only).
- The handoff (`src/api/mock/handoff.ts`, `startPiece`): one format of an idea becomes a piece. `queue_plan` and the user's New piece both use it. A plan row typed in by hand, or a format the user changed on a row, adds that format to the idea (or starts a new idea).
- `reworkSlot(slot, weekStart, db, today)`: after a hand edit to a slot's date or format, its work goes on the open days before the publish date.
- `linkOrderProblems(outputs, tasks)`: outputs whose `linksTo` target is scheduled later. Suggest a fix: reword plus a task at the target's time. A problem with that task already open counts as handled.
- `estimateTimes(blocks, wps)`: fills unpinned times from word counts. Pinned times stay, and later estimates continue from them.
- Stages (`src/domain/board.ts`): `stageFlow(piece)` (the waterfall for its format: no script, no Writing; no shot list, no Production; not a video, no Editing), `nextStage`, `canMoveStage` (one step forward, any step back; the mock's `moveStage` refuses anything else), `TAB_OPENS` and `openTabs` (each tab opens at a stage and stays open), `defaultTab` (the newest open tab).
- Scripts (`src/domain/script.ts`): `wordDiff` (removed and added words, or the old line whole then the new when they share little), `scriptRows` (a cut line followed by its replacement is one row, a rewrite),  `hookBlock` (the first line under a "Hook" heading, else the first line), `tighten` (the scripted agent's rewrite: cuts filler words and soft openers; null when there's nothing to cut), `promiseTask` (a line promising something after posting, like "in the pinned comment", names its task), `shotsFromNotes` (one shot per filming note without a shot, with a framing and group read from the note), `reviewSummary` ("rewrote 4 and cut 2 in v3"), `beforeChanges` and `afterChanges` (the script without the pending rewrite, and with it accepted). Switching style never changes blocks; each style only shows them differently.
- Posts (`src/domain/outputs.ts`): `addableKinds` (by format), `platformsFor`, `outputLabel`, `newOutput` (named and dated from the main post: a teaser the day before and linked, a vertical cut the day after, a cross-post two days after), `cantRemove` (one another post links to, the last main post, one already out).
- Footage (`src/domain/footage.ts`): `unlinkedFiles` (folder files no shot links to yet), `shotNumberIn` (SC03_T2.mov → 3), `matchFiles` (videos by name; photos fill empty frames in the order taken), `folderSummary`, `fileKind` (video or photo by extension). A take is a link to one of these files.
- Edit (`src/domain/edit.ts`): `brollRows` (the B-roll group's shots, else all, with where each goes from its line's time and the kept take), `exportSlots` (latest cut, 16:9 master for YouTube, 9:16 cut for vertical posts) and `brollCsv` (the hand-off: the B-roll list as a CSV).
- Publish (`src/domain/publish.ts`): `chapters` (YouTube chapters from script headings and times, the first at 00:00), `feedPreview` (LinkedIn's cut at about 210 characters, on a word), `mediumHtml`, `afterPostingTasks` (reply for the first hour at the main post's time, 48-hour numbers two days later; not added twice), `draftCaption` (the scripted agent's caption per platform), `thumbnailIdeas` and `simulatedResult` (deterministic numbers for the simulated screenshot).
- Workspace (`src/domain/workspace.ts`): `applyScriptChoice` (first run's "How do you write scripts?" sets the long-video and short templates; articles and photos keep theirs), `suggestSources` (scripted public sources by topic, with an honest fallback), `shortNameOf`, `voiceFromAnswers` (three words become a rule; a pasted sample sets sentence length; the creator's own), `AGENT_TOOLS` (the tool names; the status bar and the cde-mcp row count them).
- `slips(db, today)`: overdue tasks whose `blocks` WorkBlock is still ahead. Each comes with option builders (film on the next free morning, use stock, move the piece and its outputs).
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
  createPiece(input: { title; format; platforms?; ideaId?; ideaFormatId? }): Promise<ID>;   // the handoff; without ideaId it starts a new idea
  addOutput(pieceId: ID, output: Partial<Output> & { platform; kind }): Promise<ID>;   // the user's own add_output
  removeOutput(id: ID): Promise<void>;                                                 // refused when cantRemove says why  // the user's own "New piece", in Queued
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
  updatePlanSlot(planId: ID, slotId: ID, patch: Partial<PlanSlot>): Promise<void>;  // a new date or format redoes its work days
  addPlanSlot(planId: ID, slot?: Partial<PlanSlot>): Promise<ID>;
  removePlanSlot(planId: ID, slotId: ID): Promise<void>;
  reorderPlanSlots(planId: ID, ids: ID[]): Promise<void>;
  // ideas (user writes): an idea and its formats
  createIdea({ title, format, pillarId?, fromFindId? }): Promise<ID>;      // with one format
  updateIdea(id, { title?, pillarId?, patternId? }): Promise<void>;
  addIdeaFormat(ideaId, format): Promise<ID>;
  updateIdeaFormat(ideaId, formatId, { platforms }): Promise<void>;
  removeIdeaFormat(ideaId, formatId): Promise<void>;                     // only while it's in the bank
  updateBriefField(ideaId, formatId, key, text); resolveBriefSuggestion(ideaId, formatId, key, accept); pickHook(ideaId, formatId, optionId);
  toggleBriefItem(ideaId, 'learnFrom' | 'needs', itemId): Promise<void>;  // the idea's shared research
  addIdeaToPlan(ideaId, formatId): Promise<ID>;                          // one format into the draft plan
  approvePlan(planId: ID): Promise<AgentChange>;    // runs the queue_plan tool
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
  sendMessage(thread: string, text: string): Promise<void>;   // the reply arrives via subscribe
  chooseOption(messageId: ID, optionId: string): Promise<void>; // answer a ChatChoice ("dismissed" = Not now)
  stopAgent(thread: string): Promise<void>;                     // Stop during research; nothing half-done is saved
  undoChange(id: ID): Promise<void>;
  subscribe(listener: (event: DbEvent) => void): () => void;  // hooks invalidate queries on events
  // dev
  resetDemo(mode: 'seed' | 'empty'): Promise<void>;
}
```

## Agent tools (the mock implements these; the real cde-mcp will later expose the same names)

Each one mutates the db, records an `AgentChange` with undo patches, and returns a summary.

| Tool | Effect |
|---|---|
| `research_topic` | Creates a brief (Find kind brief) with findings and source counts |
| `save_find` | Adds a find to the inbox |
| `propose_plan` | Creates or updates a draft Plan (version + 1) |
| `queue_plan` | Only after the user approves: each row (one format of an idea) goes through the handoff: a Piece in Queued linked to its idea and format, script and captions from that format's brief, posts dated, prep tasks once per idea; then its WorkBlocks |
| `suggest_ideas` | Turns this morning's finds into an idea list, each with why now, a pillar where one fits, a general pattern and one format to start with |
| `write_brief` | Fills the open format's brief fields the user hasn't touched; on edited ones, attaches a suggestion; adds sources, reading and needs to the idea |
| `create_content` | Creates a Piece (the agent can create pieces only from an approved plan or an explicit user request) |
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
- Ideas, contains "plan": `proposePlan` from top finds, then `propose_plan`, with a reply that explains each move (days off, long video pushed, hours).
- Ideas, a request to add to the plan ("Add a desk tour video too"): `checkOverload`. If it fits, add it (`propose_plan`, new version). If over, reply with a `ChatChoice` and change nothing; the user's pick is applied with `propose_plan` and its own receipt.
- Piece, "tighten" / "rewrite": `save_draft` on non-user-edited blocks (old line struck, new line added, in a new version; the previous version is kept), `suggest_edit` on user-edited ones. Shots covering a rewritten line get a suggestion. While a rewrite waits for review it doesn't start another.
- Piece, "hook": `propose_variations`, options under the hook line with the current one first and picked.
- Piece, "don't rewrite" / "just read": `suggest_edit` only, at most one suggestion, with a reply saying nothing else changed.
- Piece, "shot list": `set_shot_list` from filming notes.
- A comment sent from a line: `suggest_edit` on that line (scripted for the seed comment, using the 62 meetings the script already states), or an honest reply that it can't tell what to change.
- After the user saves a line that promises something after posting: `add_task` at the main post's time, with a receipt in the piece thread.
- Piece, "thumbnail" / "caption": `propose_variations` (three concepts on the YouTube post) / `save_draft` on outputs (captions that differ by platform; a field the user typed in gets a suggestion instead).
- Agent changes started from a button (resolving a slip, Make a shot list, the teaser fix, reading a screenshot) post a short message with the receipt in the piece's conversation.
- Board or Calendar, "move … to …": `reschedule`. If the target day is off, ask first.
- Anything else: a short honest reply: "In the demo I can research, plan, rewrite, suggest and reschedule. Try 'Research: …' or 'Plan next week'."

Each morning (on app load, when the mock date's morning hasn't been processed yet) the agent runs `slips()` and posts any slip to the relevant piece thread and to the board thread.

## Seed data: "Mira's studio", today is Sat 12 Dec 2026

Settings: 17 h a week; days off 25 Dec, 31 Dec, 1 Jan; durations: short 3 h over 2 days (based on 8), long video 12 h over 5 to 7 days (based on 4), article 2 h (based on 11), carousel 2 h (based on 3), photo 1 h over 1 day (based on 1).

Templates (each piece can still switch):

| Format | Script style | Shot list | Times | Platforms |
|---|---|---|---|---|
| long-video | timed | on | estimated | youtube |
| short | doc | on | estimated | tiktok, reels, shorts |
| article | doc | off | off | linkedin |
| carousel | doc | off | off | instagram |
| photo | none | on (frames) | off | instagram |

Topics: Remote work habits; Desks on a budget; Focus and attention; Calendar and note tools.

Finds this morning (21 total; show 3): "People who tried a four-day week, and what changed" (r/WorkFromHome, "In Remote work habits, one of your topics · 400 upvotes in a day"); "A desk under $300 that doesn't look cheap" (r/battlestations, "Your desk posts got 3x the saves of everything else this month"); "Calendar apps add automatic scheduling" (The Verge, "New in Calendar and note tools, one of your topics").

Pieces (11 before any plan is approved):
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
- Undo restores each touched row exactly. It refuses while a later, not-undone change touched the same rows, and names that change.
- Chat messages are conversation, not data, so they carry no AgentChange of their own; the changes they mention do.
- A failed write rolls back every row it touched.
- Long video `spreadDays` is 5 (the "5 to 7 days" in the seed is a range; the planner needs one number).
- The seed's history (12 pieces from 13 Nov to 4 Dec, plus this week's two) is what backs the three insights.
- The 1,240-word draft of "What a year of posting daily taught me" is in `seed/articleDraft.ts`. The note-takers script keeps v1 and v2 as earlier versions.
- User moves (calendar, board strip, board columns) are user writes: no receipt, but a toast with Undo that writes the old value back. `outputMoveEffects` in `src/domain/moves.ts` decides what else moves with an output (its piece's target date when it's the main post), for both the user and the agent's `reschedule`.
- The mock agent understands "move <piece or post> to <day> [at <time>]" on the board and calendar thread. It asks before using a day off, and after a move it points out any teaser that now goes out first, offering to reword or move it without changing anything.
- Ideas, thread `idea:<id>` (sent as `idea:<id>:<formatId>` for the format whose brief is open; the conversation is the idea's): "research" runs research and adds its sources and a reading list of three to the brief; "hook" proposes three hooks (one per pattern, the idea's own first); "main content" fills the format's fields; "caption" drafts one from the hook and close, flagging the free-product guardrail. Scripted text leaves [brackets] where only the creator knows the answer.
- Ideas bank thread: "Give me ideas" runs `suggest_ideas`; "Plan next week" plans every format still in the bank (not already a piece), ideas newest reason first.
- The db's stored shape is version 7 (`cde.db.v7`; v7 gave ideas formats and every piece an idea; footage folders came in v5, v6 dropped the editor setting; M5 added script versions, the article draft and the shot list's kit; M7 added the voice, agent, research and first-run settings); older saved data is replaced by the seed.
- Saved data with the current version but an older shape (from while the app was being changed) is replaced by the seed on load, instead of crashing a screen.
- "Reset demo data" and "Start empty" wait for the fresh data before moving on, so first run never opens with the old studio's settings.
- `Piece.shootKit` is the shot list's "Kit" field. Its day is the shoot work block; its location and order are derived from the shots.
