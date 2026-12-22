// The data model. Collections are maps keyed by id so undo
// patches can restore any row directly.
import type { Format, FormatFamily } from './format';
export type { Format, FormatFamily };

export type ID = string;
export type ISODate = string; // "2026-12-18"
export type ISODateTime = string; // "2026-12-18T19:00"

export type Platform = 'youtube' | 'tiktok' | 'reels' | 'shorts' | 'instagram' | 'linkedin' | 'medium';
export type Stage = 'queued' | 'writing' | 'production' | 'editing' | 'scheduled' | 'published';
export type Author = 'user' | 'agent';
export type ScriptStyle = 'doc' | 'two-column' | 'timed' | 'none';

export const STAGES: Stage[] = ['queued', 'writing', 'production', 'editing', 'scheduled', 'published'];

export interface Piece {
  id: ID;
  title: string;
  format: Format;
  stage: Stage;
  targetDate?: ISODate;
  scriptStyle: ScriptStyle;
  hasShotList: boolean;
  /** The idea it was made from. Every piece has one; an idea can be made into several pieces. */
  ideaId: ID;
  findIds: ID[];
  topicId?: ID;
  createdBy: Author;
  footageFolder?: string;
  /**
   * The files CDE sees in the footage folder. It links to them by name and never copies
   * them. Phase 1 simulates the folder; the desktop app reads it from disk.
   */
  footage?: FootageFile[];
  /** Shot list: what to bring on the shoot day. */
  shootKit?: string;
  /** Edit tab export slots: a file dropped or a link typed, by name (plus real disk path in the Mac app for preview). */
  exports?: Partial<Record<ExportSlot, { name: string; at: ISODateTime; path?: string }>>;
}

export type ExportSlot = 'cut' | 'master' | 'vertical';

export interface FootageFile {
  name: string;
  kind: 'video' | 'photo';
  durationSec?: number;
  fps?: number;
  width?: number;
  height?: number;
  at: ISODateTime;
}

/** Text fields of a post the agent may draft. Once the user types in one, the agent can only suggest. */
export type OutputField = 'title' | 'subtitle' | 'caption' | 'description' | 'coverText';

export interface Output {
  id: ID;
  pieceId: ID;
  platform: Platform;
  kind: 'main' | 'vertical-cut' | 'teaser' | 'text-post' | 'crosspost';
  label: string;
  scheduledAt?: ISODateTime;
  status: 'draft' | 'ready' | 'reminder-set' | 'posted';
  postedAt?: ISODateTime;
  linksTo?: ID;
  cut?: { from: string; to: string };
  title?: string;
  titleOptions?: string[];
  caption?: string;
  coverText?: string;
  hashtags?: string[];
  description?: string;
  tags?: string[];
  /** Medium: the line under the title. */
  subtitle?: string;
  /** YouTube: thumbnail concepts, each with why it might work. */
  thumbnails?: { id: ID; text: string; why: string }[];
  userEdited?: OutputField[];
  suggestion?: { id: ID; field: OutputField; text: string };
}

export type WorkKind = 'shoot' | 'edit' | 'broll' | 'export-due' | 'target';

export interface WorkBlock {
  id: ID;
  pieceId: ID;
  kind: WorkKind;
  date: ISODate;
  time?: string;
  hours: number;
  label?: string;
}

export interface ScriptBlock {
  id: ID;
  section?: string;
  audio: string;
  visual?: string;
  time?: { value: string; pinned: boolean };
  author: Author;
  userEdited: boolean;
  /** Original spoken line drafted by the agent before the creator rewrote it (used for Living Voice Corpus diffing). */
  agentOriginal?: string;
  change?: { kind: 'insert' | 'delete'; by: 'agent'; version: number };
  suggestion?: { id: ID; text: string; by: 'agent' };
  /** `lines`: every line a comment covers, when it was made on a selection. */
  comments?: { id: ID; author: Author; text: string; sentToAgent: boolean; lines?: ID[] }[];
}

export interface Script {
  pieceId: ID;
  version: number;
  blocks: ScriptBlock[];
  hookOptions?: { id: ID; text: string; selected: boolean }[];
  /** Earlier versions, oldest first. A new one is kept each time the agent saves a draft. */
  versions?: ScriptVersion[];
}

export interface ScriptVersion { version: number; at: ISODateTime; blocks: ScriptBlock[] }

export interface Take { id: ID; clip: string; durationSec: number; kept: boolean; note?: string }

export interface Shot {
  id: ID;
  pieceId: ID;
  order: number;
  group?: string;
  framing: 'close-up' | 'medium' | 'wide' | 'insert' | 'screen';
  line: string;
  scriptBlockId?: ID;
  description: string;
  location: string;
  done: boolean;
  takes: Take[];
  userEdited: boolean;
  suggestion?: { id: ID; field: 'line' | 'description' | 'framing'; text: string };
}

export interface Topic { id: ID; name: string; shortName: string; sources: string[]; newToday: number; lastCheckedAt?: ISODateTime }

export interface Find {
  id: ID;
  topicId?: ID;
  kind: 'find' | 'brief';
  source: string;
  title: string;
  url?: string;
  why: string;
  findings?: { text: string; sourceCount: number }[];
  sourceCount?: number;
  /** Briefs: where the findings came from. We keep these names and links, never the pages. */
  sources?: string[];
  savedAt: ISODateTime;
}

/** One unit of planned work for a slot; becomes a WorkBlock when the piece is made. */
export interface PlannedWork { kind: 'shoot' | 'edit' | 'export-due'; date: ISODate; hours: number }

export interface PlanSlot {
  id: ID;
  publishDate: ISODate;
  format: Format;
  title: string;
  platforms: Platform[];
  hoursThisWeek: number;
  work: PlannedWork[];
  findIds: ID[];
  /** The idea this slot would be made from. */
  ideaId?: ID;
  extraOutputs?: { platform: Platform; kind: Output['kind']; label: string }[];
}

/** Something to plan: an idea from the bank, or what the user asks to add. */
export interface PlanIdea {
  title: string;
  format: Format;
  platforms: Platform[];
  findIds: ID[];
  extraOutputs?: PlanSlot['extraOutputs'];
  ideaId?: ID;
}

// ---- Strategy and ideas (M4b) ----

export interface Pillar { id: ID; name: string; description: string }
export interface EngagementPattern { id: ID; name: string; why: string; rule: string }
export interface Strategy {
  pillars: Pillar[];
  guardrails: string[];
  patterns: EngagementPattern[];
}

/** The idea's research, shared by every piece made from it. */
export interface IdeaBrief {
  /** Before you make it: things to read, watch, get or do. Open ones become prep tasks for the first piece. */
  prep: { id: ID; text: string; note?: string; url?: string; done: boolean }[];
  /** Where the research came from, for reference (checkable on the piece's Research tab). */
  sources: { id: ID; title: string; note?: string; url?: string; done?: boolean }[];
}
/**
 * The story. Formats are picked when it's made (Make it); each becomes its own piece on the
 * board. What it became is derived from the pieces (`piecesOf`).
 */
export interface Idea {
  id: ID;
  title: string;
  /** The creator's notes. The agent may add to them (write_brief), with a receipt and Undo. */
  notes: string;
  /** From the agent, pre-ticked at Make it. */
  suggestedFormat?: Format;
  /** Captured on the phone (typed or a voice note). */
  fromPhone?: boolean;
  pillarId?: ID;
  patternId?: ID;
  /** Backed by a find: its reason, source and date. */
  whyNow?: { text: string; source: string; at: ISODateTime; findIds: ID[] };
  listIds: ID[];
  findIds: ID[];
  brief: IdeaBrief;
  createdBy: Author;
  createdAt: ISODateTime;
}
export interface IdeaList { id: ID; name: string; description?: string; createdBy: Author; createdAt: ISODateTime }

/** One week's whole load against the weekly hours: the work already there plus what is being placed. */
export interface WeekLoad { weekStart: ISODate; load: number; weekly: number }

/** A choice offered when a picked date would overload a week or leave no time for the work. Nothing changes until the user picks. */
export interface PlacementOption {
  id: 'date' | 'smaller' | 'anyway';
  title: string;
  consequence: string;
  placement: Omit<PlanSlot, 'id'> & { weekStart: ISODate; dayOff: boolean; tooSoon?: boolean };
}

/** One piece the agent proposes: an idea, its format, where it goes and when. The user can untick or change it. */
export interface ProposalRow extends Omit<PlanSlot, 'id'> {
  id: ID;
  ideaId: ID;
  ticked: boolean;
  /** Pieces the idea had when proposed. More by approval time means it was made meanwhile, so the row is skipped. */
  madeBefore: number;
  dayOff: boolean;
  /** A date picked by hand left no day for some of its work. */
  tooSoon?: boolean;
}

/** One idea pitched by the agent in chat. Nothing enters the Ideas bank until the creator clicks Save. */
export interface IdeaPitch {
  id: ID;
  title: string;
  angle: string;
  suggestedFormat?: Format;
  /** Real reference post/video URL backing this pitch (never fabricated). */
  referenceUrl?: string;
  /** Short source label (e.g., "youtube.com", "@channel", "theverge.com"). */
  referenceSource?: string;
  /** Real observed proof metric (e.g., "420k views") — omitted if unknown. */
  referenceMetric?: string;
}

/**
 * A decision the agent put to the user in chat. Nothing changes until they pick. Both kinds are
 * snapshots: an idea made (more pieces than `madeBefore`) or removed since is skipped at approval.
 * `proposal`: pieces to make (a week, or one idea), edited by the user, then made or dismissed.
 * `overload`: one piece that won't fit as asked, with choices and the load of each week it touches;
 * `resolved` is the option picked or "dismissed".
 * `pitches`: brainstormed ideas to discuss (Talk) or selectively add (Save) without cluttering the bank.
 */
export type ChatChoice =
  | { kind: 'proposal'; weekStart: ISODate; notes: string[]; rows: ProposalRow[]; resolved?: 'made' | 'dismissed'; /** Pieces actually made (stale rows are left). */ made?: number }
  | { kind: 'overload'; ideaId: ID; request: PlanIdea; weeks: WeekLoad[]; options: PlacementOption[]; madeBefore: number; resolved?: string; /** 0 when it closed because its idea was made or removed meanwhile. */ made?: number };

export interface Task {
  id: ID;
  pieceId: ID;
  outputId?: ID;
  title: string;
  due?: ISODateTime;
  done: boolean;
  blocks?: ID;
  source?: { kind: 'script-line'; blockId: ID } | { kind: 'agent' } | { kind: 'user' };
}

export interface Result {
  outputId: ID;
  enteredAt: ISODateTime;
  views?: number;
  likes?: number;
  saves?: number;
  comments?: number;
  follows?: number;
}

export interface Insight {
  id: ID;
  title: string;
  basis: string;
  bars: { label: string; value: number; strong: boolean }[];
  action?: { label: string; to: string };
}

export type AgentProviderId = 'claude' | 'codex' | 'antigravity';
export type AgentEffort = 'low' | 'medium' | 'high';

export interface Settings {
  studioName: string;
  weeklyHours: number;
  daysOff: ISODate[];
  readingWordsPerSecond: number;
  /** basedOn null = starting guess */
  durations: Record<Format, { hours: number; spreadDays: number; basedOn: number | null }>;
  templates: Record<Format, { scriptStyle: ScriptStyle; shotList: boolean; platforms: Platform[] }>;
  advanced: { showTerminal: boolean; showToolCount: boolean };
  phone: { paired: boolean; name?: string; lastSync?: ISODateTime };
  /** How the agent runs. CDE never sees the login; each CLI handles its own sign-in. */
  agent: {
    provider?: AgentProviderId;
    mode: 'plan' | 'api-key';
    /** Per-provider auth preference when a user has both CLI login and an API key configured. */
    modes?: Partial<Record<AgentProviderId, 'plan' | 'api-key'>>;
    signedIn: boolean;
    /** Optional per-provider model ID ('default' or explicit model name). */
    models?: Partial<Record<AgentProviderId, string>>;
    /** Reasoning / thinking effort level. */
    effort?: AgentEffort;
  };
  voice: BrandVoice;
  /** False until first run is done (or skipped). */
  firstRunDone: boolean;
  footageFolder: string;
  strategy: Strategy;
}

export interface VoiceReference {
  id: ID;
  name: string;
  text: string;
  kind: 'file' | 'paste';
}

/** How the creator sounds. Drafted by the agent from their posts, or from three questions at first run. */
export interface BrandVoice {
  audience: string;
  rules: string[];
  avoid: string[];
  author: Author;
  /** Posts it was drafted from; null when it came from the first-run questions. */
  basedOn: number | null;
  /** Default content language: 'auto' (match prompt), 'id' (Bahasa Indonesia), 'en' (English), or custom. */
  language?: string;
  /** Spoken register, e.g. "Santai (aku/kamu, mixed English tech terms)". */
  register?: string;
  /** Up to 3 reference scripts/captions/subtitles attached as files or pasted text. */
  references?: VoiceReference[];
  /** Legacy verbatim writing samples (kept for backward compatibility). */
  samples?: string[];
}

export interface ChatMessage {
  id: ID;
  thread: string; // "ideas", "board", "piece:<id>"
  role: 'user' | 'agent';
  text: string;
  changeIds: ID[];
  attachments?: { kind: 'brief' | 'progress'; id: ID }[];
  choice?: ChatChoice;
  /** Brainstormed ideas pitched by the agent to discuss (Talk) or selectively add (Save). */
  pitches?: IdeaPitch[];
  /** Interactive hook options presented as a docked askUser prompt above the composer. */
  hookPicker?: { pieceId: ID; options: { id: ID; text: string }[]; resolved?: ID | 'dismissed' };
  /** Sent from the phone while the Mac was asleep; the agent answers when it wakes. */
  waiting?: true;
  /** Set when an agent turn failed, storing the prompt so the user can retry in one click. */
  failedPrompt?: string;
  /** The staged screenshot the failed turn carried, so Retry sends it again. */
  failedImage?: string;
  /** Transparent BYO-AI token usage when returned by a provider turn. */
  usage?: { inputTokens: number; outputTokens: number; cachedInputTokens?: number; provider: AgentProviderId; mode: 'plan' | 'api-key'; model?: string };
  at: ISODateTime;
}

/** A learned voice example captured from a creator's real script edits, hooks, or CTAs. */
export interface VoiceExample {
  id: ID;
  pieceId: ID;
  pieceTitle: string;
  format: Format;
  pillarId?: ID;
  kind: 'edit-diff' | 'hook' | 'cta';
  /** What the agent originally wrote (present for `edit-diff`). */
  beforeText?: string;
  /** What the creator rewrote or finalized. */
  afterText: string;
  pinned?: boolean;
  createdAt: ISODateTime;
}

/** Every table an undo patch can touch. Scripts are keyed by pieceId, results by outputId. */
export interface Tables {
  pieces: Piece;
  outputs: Output;
  blocks: WorkBlock;
  scripts: Script;
  shots: Shot;
  topics: Topic;
  finds: Find;
  tasks: Task;
  results: Result;
  messages: ChatMessage;
  ideas: Idea;
  ideaLists: IdeaList;
  voiceExamples: VoiceExample;
}
export type TableName = keyof Tables;

// before: null = didn't exist, undo deletes it. after: the row as the agent left it (null = removed);
// if it's different now, the user changed it since and Undo would lose their edit.
// In `settings`, the id is the part that changed: strategy or voice.
export interface Patch { table: TableName | 'settings'; id: ID; before: unknown | null; after?: unknown | null }

export interface AgentChange {
  id: ID;
  at: ISODateTime;
  tool: string;
  summary: string;
  detail: string;
  target?: { kind: 'piece' | 'output' | 'script' | 'shot' | 'task' | 'find' | 'idea' | 'settings'; id: ID };
  undo: Patch[];
  undone: boolean;
}

export type Db = { [T in TableName]: Record<ID, Tables[T]> } & {
  settings: Settings;
  changes: Record<ID, AgentChange>;
  meta: { version: 10; lastMorning?: ISODate; macAsleep?: boolean; demoClock?: boolean; lastResearchCheck?: ISODateTime };
};
