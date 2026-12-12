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
  findIds: ID[];
  topicId?: ID;
  createdBy: Author;
  footageFolder?: string;
}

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
  comments?: { id: ID; author: Author; text: string; sentToAgent: boolean }[];
}

export interface Script {
  pieceId: ID;
  version: number;
  blocks: ScriptBlock[];
  hookOptions?: { id: ID; text: string; selected: boolean }[];
}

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
  extraOutputs?: { platform: Platform; kind: Output['kind']; label: string }[];
}

/** Something to plan: what the agent proposes from finds, or what the user asks to add. */
export interface PlanIdea {
  title: string;
  format: Format;
  platforms: Platform[];
  findIds: ID[];
  extraOutputs?: PlanSlot['extraOutputs'];
}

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
  editorExport: 'capcut' | 'premiere' | 'fcp' | 'resolve' | 'list';
  advanced: { showTerminal: boolean; showToolCount: boolean };
  phone: { paired: boolean; name?: string; lastSync?: ISODateTime };
  footageFolder: string;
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
}
export type TableName = keyof Tables;

export interface Patch { table: TableName; id: ID; before: unknown | null } // null = didn't exist, undo deletes it

export interface AgentChange {
  id: ID;
  at: ISODateTime;
  tool: string;
  summary: string;
  detail: string;
  target?: { kind: 'piece' | 'output' | 'plan' | 'script' | 'shot' | 'task' | 'find'; id: ID };
  undo: Patch[];
  undone: boolean;
}

export type Db = { [T in TableName]: Record<ID, Tables[T]> } & {
  settings: Settings;
  changes: Record<ID, AgentChange>;
  meta: { version: 1; lastMorning?: ISODate };
};
