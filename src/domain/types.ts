// The data model from docs/DOMAIN.md. Collections are maps keyed by id so undo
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
  planId?: ID;
  /** The idea it belongs to (every piece has one), and which of the idea's formats it is. */
  ideaId?: ID;
  ideaFormatId?: ID;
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
  /** Edit tab export slots: a file dropped or a link typed, by name only. */
  exports?: Partial<Record<ExportSlot, { name: string; at: ISODateTime }>>;
}

export type ExportSlot = 'cut' | 'master' | 'vertical';

export interface FootageFile { name: string; kind: 'video' | 'photo'; durationSec?: number; at: ISODateTime }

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

export interface Topic { id: ID; name: string; shortName: string; sources: string[]; newToday: number }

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

/** One unit of planned work for a slot; becomes a WorkBlock when the plan is queued. */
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
  /** The idea and which of its formats this slot is. */
  ideaId?: ID;
  ideaFormatId?: ID;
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
  ideaFormatId?: ID;
}

// ---- Strategy and ideas (M4b) ----

export interface Pillar { id: ID; name: string; description: string }
export interface EngagementPattern { id: ID; name: string; why: string; rule: string }
export interface Strategy {
  pillars: Pillar[];
  guardrails: string[];
  patterns: EngagementPattern[];
}

export type BriefKey = 'hook' | 'story' | 'outline' | 'visual' | 'thumbnail' | 'broll' | 'close' | 'caption';
/** Like a script block: once the user types in it, the agent can only suggest. */
export interface BriefField { text: string; author: Author; userEdited: boolean; suggestion?: { id: ID; text: string } }
/** One format's brief: the fields that format needs (a short's B-roll, an article's outline). */
export interface FormatBrief {
  fields: Partial<Record<BriefKey, BriefField>>;
  hookOptions?: { id: ID; text: string }[];
}
/**
 * One way to tell the idea: a format, where it goes, and its own brief. When it reaches the
 * board it becomes a piece (`pieceId`), and its brief is kept as the record of how it started.
 */
export interface IdeaFormat {
  id: ID;
  format: Format;
  platforms: Platform[];
  brief: FormatBrief;
  pieceId?: ID;
  /** When it became a piece; its brief stops feeding the piece then. */
  startedAt?: ISODateTime;
}
/** The idea's research, shared by all its formats. */
export interface IdeaBrief {
  sources: { id: ID; title: string; note?: string }[];
  learnFrom: { id: ID; title: string; why: string; done: boolean }[];
  needs: { id: ID; text: string; done: boolean }[];
  sequels: string[];
}
/** The story. It can be told in several formats; each becomes its own piece on the board. */
export interface Idea {
  id: ID;
  title: string;
  formats: IdeaFormat[];
  pillarId?: ID;
  patternId?: ID;
  /** Backed by a find: its reason, source and date. */
  whyNow?: { text: string; source: string; at: ISODateTime; findIds: ID[] };
  listIds: ID[];
  findIds: ID[];
  brief: IdeaBrief;
  pieceId?: ID;
  createdBy: Author;
  createdAt: ISODateTime;
}
export interface IdeaList { id: ID; name: string; description?: string; createdBy: Author; createdAt: ISODateTime }

export interface OverloadOption { id: 'smaller' | 'swap' | 'anyway'; title: string; consequence: string }

/** A decision the agent put to the user in chat. Nothing changes until they pick. */
export interface ChatChoice {
  kind: 'overload';
  planId: ID;
  idea: PlanIdea;
  plannedAfter: number;
  available: number;
  options: OverloadOption[];
  /** The option picked, or "dismissed". */
  resolved?: string;
}

export interface Plan {
  id: ID;
  status: 'draft' | 'approved' | 'discarded';
  weekStart: ISODate;
  version: number;
  slots: PlanSlot[];
  notes: string[];
}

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

export interface Settings {
  studioName: string;
  weeklyHours: number;
  daysOff: ISODate[];
  readingWordsPerSecond: number;
  /** basedOn null = starting guess */
  durations: Record<Format, { hours: number; spreadDays: number; basedOn: number | null }>;
  templates: Record<Format, { scriptStyle: ScriptStyle; shotList: boolean; times: 'estimated' | 'off'; platforms: Platform[] }>;
  advanced: { showTerminal: boolean; showToolCount: boolean };
  phone: { paired: boolean; name?: string; lastSync?: ISODateTime; features: { share: boolean; voiceNotes: boolean; shootLists: boolean } };
  /** How the agent runs. CDE never sees the login; Claude Code handles it. */
  agent: { mode: 'plan' | 'api-key'; signedIn: boolean };
  voice: BrandVoice;
  /** How often sources are checked for new finds. */
  researchEvery: 'morning' | 'twice' | 'weekly';
  /** False until first run is done (or skipped). */
  firstRunDone: boolean;
  footageFolder: string;
  strategy: Strategy;
}

/** How the creator sounds. Drafted by the agent from their posts, or from three questions at first run. */
export interface BrandVoice {
  audience: string;
  rules: string[];
  avoid: string[];
  author: Author;
  /** Posts it was drafted from; null when it came from the first-run questions. */
  basedOn: number | null;
}

export interface ChatMessage {
  id: ID;
  thread: string; // "ideas", "board", "piece:<id>"
  role: 'user' | 'agent';
  text: string;
  changeIds: ID[];
  attachments?: { kind: 'brief' | 'progress'; id: ID }[];
  choice?: ChatChoice;
  at: ISODateTime;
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
  plans: Plan;
  tasks: Task;
  results: Result;
  messages: ChatMessage;
  ideas: Idea;
  ideaLists: IdeaList;
}
export type TableName = keyof Tables;

export interface Patch { table: TableName; id: ID; before: unknown | null } // null = didn't exist, undo deletes it

export interface AgentChange {
  id: ID;
  at: ISODateTime;
  tool: string;
  summary: string;
  detail: string;
  target?: { kind: 'piece' | 'output' | 'plan' | 'script' | 'shot' | 'task' | 'find' | 'idea'; id: ID };
  undo: Patch[];
  undone: boolean;
}

export type Db = { [T in TableName]: Record<ID, Tables[T]> } & {
  settings: Settings;
  changes: Record<ID, AgentChange>;
  meta: { version: 7; lastMorning?: ISODate };
};
