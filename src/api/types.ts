import type {
  AgentChange, AgentProviderId, ChatMessage, Db, FootageFile, Format, ID, Platform, Idea, IdeaList, ISODate, ISODateTime, Output, Piece, PlacementOption, Result, ScriptBlock, Settings, Shot, Stage, TableName, Tables, Topic, VoiceReference,
} from '../domain/types';
import type { ItemOp, ResearchChange } from '../domain/items';
import type { SocialIngestionRequest, SocialIngestionResult, SocialKeyStatus } from '../domain/social';
import type { ModelOption, ScriptChoice } from '../domain/workspace';

/** What the first-run page collects. */
export interface FirstRunAnswers {
  scriptChoice?: ScriptChoice;
  voice?: {
    audience: string;
    words: string[];
    sample?: string;
    language?: string;
    register?: string;
    references?: VoiceReference[];
  };
  weeklyHours: number;
  daysOff: ISODate[];
  durations: Settings['durations'];
  topic?: { name: string; sources: string[] };
}

/** Live research, shown while it runs and never stored. */
export interface ResearchProgress { question: string; pagesRead: number; sources: { name: string; done: boolean }[] }

/** Result of checking all research topics' sources. */
export interface ResearchCheckResult {
  added: number;
  checkedTopics: number;
  errors: string[];
}
export interface AgentActivity {
  phase: 'thinking' | 'tool' | 'writing';
  label: string;
}

export type DbEvent =
  | { type: 'changed' }
  | { type: 'agent'; thread: string; state: 'idle' | 'working' }
  | { type: 'activity'; thread: string; activity: AgentActivity | null }
  | { type: 'progress'; thread: string; progress: ResearchProgress | null };

/** What the user can change on a row of the agent's proposal before approving it. */
export type ProposalRowPatch = { ticked?: boolean; publishDate?: ISODate; format?: Format };
/** Rows a removal took out, as they were. `restoreRows` puts them back (the toast's Undo). */
export type RemovedRows = { [T in TableName]?: Tables[T][] };
/** A removed list and the ideas it was on. `restoreList` puts it back on them (the toast's Undo). */
export interface RemovedList { list: IdeaList; ideaIds: ID[] }

/** Where the agent can move something to. A date for work blocks, a date and time for posts. */
export type RescheduleTarget = { kind: 'output'; id: ID; to: ISODateTime } | { kind: 'block'; id: ID; to: string };

/** Status of the local HTTP API (Mac app only; hidden inside Setup > Advanced, rule 14). */
export interface LocalApiStatus {
  running: boolean;
  port?: number;
  toolCount: number;
}

/** Live status of the active AI agent provider (mock in browser demo). */
export interface ProviderKeyStatus {
  hasKey: boolean;
  source: 'keychain' | 'env' | 'none';
  masked?: string;
}

export interface ProviderFullStatus {
  cli: { installed: boolean; signedIn: boolean; detail: string };
  apiKey: ProviderKeyStatus;
}

export interface ConnectionTestResult {
  ok: boolean;
  detail: string;
  model?: string;
}

export interface AgentStatus {
  provider: 'claude' | 'codex' | 'antigravity' | 'mock';
  installed: boolean;
  signedIn: boolean;
  mode: 'plan' | 'api-key';
  detail: string;
  executablePath?: string;
}

/** Live status of the opt-in Phone Companion server on the Mac. */
export interface PhoneSyncStatus {
  running: boolean;
  paired: boolean;
  port?: number;
  url?: string;
  tailscaleUrl?: string;
}

/** Short-lived QR code payload returned when the creator starts phone pairing. */
export interface PhonePairingInfo {
  url: string;
  tailscaleUrl?: string;
  qrDataUrl: string;
  expiresAt: string;
}

/**
 * The only way the UI reads or changes data. The desktop app (IPC), a paired phone (HTTP)
 * and the in-browser demo all implement it.
 * User writes create no receipts. Agent writes return or post an AgentChange.
 */
export interface CdeApi {
  // reads
  /** The date the app treats as today. Fixed in the mock; the system date later. */
  today(): ISODate;
  getSnapshot(): Promise<Db>;
  getThread(thread: string): Promise<ChatMessage[]>;

  // user writes (no receipts)
  updatePiece(id: ID, patch: Partial<Piece>): Promise<void>;
  moveStage(id: ID, stage: Stage): Promise<void>;
  /** Typing in a text field makes it the user's; the agent can then only suggest. */
  updateOutput(id: ID, patch: Partial<Output>): Promise<void>;
  resolveOutputSuggestion(outputId: ID, accept: boolean): Promise<void>;
  addTask(pieceId: ID, title: string, due?: ISODateTime): Promise<ID>;
  /** Another platform, a vertical cut, a teaser or a cross-post, named and dated from the main post. */
  addOutput(pieceId: ID, output: Partial<Output> & Pick<Output, 'platform' | 'kind'>): Promise<ID>;
  /** Refuses the last main post, one another post links to, or one already out. */
  removeOutput(id: ID): Promise<void>;
  /** Drag on the calendar or board strip. `null` puts it back in the unscheduled tray. */
  moveOutput(id: ID, to: ISODateTime | null): Promise<void>;
  /** `time` places it at an hour (week view); omitted keeps its time; `null` makes it untimed again. */
  moveBlock(id: ID, date: ISODate, time?: string | null): Promise<void>;
  updateScriptBlock(pieceId: ID, blockId: ID, patch: Partial<ScriptBlock>): Promise<void>;
  insertScriptBlock(pieceId: ID, afterId: ID | null, block?: Partial<ScriptBlock>): Promise<ID>;
  deleteScriptBlock(pieceId: ID, blockId: ID): Promise<void>;
  setScriptStyle(pieceId: ID, style: Piece['scriptStyle']): Promise<void>;
  reorderScriptBlocks(pieceId: ID, ids: ID[]): Promise<void>;
  addComment(pieceId: ID, blockId: ID, text: string, lines?: ID[]): Promise<ID>;
  removeComment(pieceId: ID, blockId: ID, commentId: ID): Promise<void>;
  /** Picking one of the agent's hook options writes it into the hook line as the user's text. */
  pickScriptHook(pieceId: ID, optionId: ID): Promise<void>;
  resolveSuggestion(kind: 'script' | 'shot', id: ID, accept: boolean): Promise<void>;
  /** All pending changes, or only `ids` (one line's rewrite). */
  reviewChanges(pieceId: ID, accept: boolean, ids?: ID[]): Promise<void>;
  replaceScriptBlocks(pieceId: ID, blocks: ScriptBlock[]): Promise<void>;
  restoreVersion(pieceId: ID, version: number): Promise<void>;
  upsertShot(shot: Partial<Shot> & { pieceId: ID }): Promise<ID>;
  reorderShots(pieceId: ID, ids: ID[]): Promise<void>;
  deleteShot(id: ID): Promise<void>;
  /** Links a file in the piece's footage folder to a shot (a take). Files are linked, never copied. */
  linkClip(shotId: ID, fileName: string): Promise<void>;
  unlinkTake(shotId: ID, takeId: ID): Promise<void>;
  /** Links the folder's files to shots: by name for videos (SC03_T2 → shot 03), in order for photos. */
  matchFiles(pieceId: ID): Promise<number>;
  /**
   * Opens the system's folder picker and lists the footage in the folder chosen: names, types
   * and dates only, nothing copied. `null` if closed without choosing. The caller saves it.
   */
  chooseFolder(kind: 'video' | 'photo'): Promise<{ name: string; files: FootageFile[] } | null>;
  /** Opens a native file picker for a finished video/photo export. `null` if cancelled. */
  chooseMediaFile(): Promise<{ name: string; path?: string } | null>;
  /** Opens a native file picker for a voice reference document (.txt, .md, .srt, .vtt, .docx, .rtf). `null` if cancelled. */
  chooseReferenceFile(): Promise<{ name: string; text: string } | null>;
  /** Saves an export (e.g. B-roll CSV or timeline XML) to disk in the Mac app, or downloads it in the browser demo. */
  saveExport(file: { filename: string; mime: string; content: string }): Promise<{ saved: boolean; path?: string }>;
  /** Exports a CapCut-ready folder of numbered clip links + shot-map.txt in script order. */
  exportCapCutFolder(pieceId: ID): Promise<{ saved: boolean; path?: string; count: number }>;
  /** Prints an HTML document using Electron's native print dialog (or window.print in the browser demo). */
  printHtml(title: string, html: string): Promise<void>;
  keepTake(shotId: ID, takeId: ID): Promise<void>;
  setReminders(pieceId: ID): Promise<void>;
  markPosted(outputId: ID): Promise<void>;
  enterResult(r: Result): Promise<void>;
  toggleTask(id: ID): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  upsertTopic(topic: Partial<Topic> & { name: string }): Promise<ID>;
  deleteTopic(id: ID): Promise<void>;
  /** Checks all research topics' feeds now and saves any new finds (zero AI tokens). */
  checkResearch(): Promise<ResearchCheckResult>;
  /** Dismisses one find from Ideas > Finds. */
  deleteFind(id: ID): Promise<void>;
  /** Removes every find not linked to an idea or piece. Returns how many were cleared. */
  clearUnusedFinds(): Promise<number>;
  /** Saves the first-run answers in one go and marks first run done; `null` is "Skip for now". */
  finishFirstRun(answers: FirstRunAnswers | null): Promise<void>;

  // ideas (user writes)
  /** `fromFindId` fills the title and why now from a find; `findIds` links more finds (a follow-up). */
  createIdea(input: {
    title: string;
    pillarId?: ID;
    notes?: string;
    fromFindId?: ID;
    findIds?: ID[];
    suggestedFormat?: Format;
    fromPhone?: boolean;
    referenceUrl?: string;
    referenceSource?: string;
    referenceMetric?: string;
  }): Promise<ID>;
  /** Phone: a take filmed for a shot (simulated). Its clip joins the piece's footage, named for Match by name. Returns the take id. */
  recordTake(shotId: ID): Promise<ID>;
  /** Phone: a link from the share sheet, saved to Finds with your note. */
  saveFind(input: { url: string; note?: string }): Promise<ID>;
  updateIdea(id: ID, patch: Partial<Pick<Idea, 'title' | 'pillarId' | 'patternId' | 'notes' | 'suggestedFormat'>>): Promise<void>;
  /**
   * Make it: one piece per format, in Queued, with its posts dated at each platform's time,
   * its work days on the calendar and the idea's prep tasks (first piece only). Returns the piece ids.
   */
  makeIt(input: { ideaId: ID; pieces: { format: Format; platforms: Platform[]; publishDate: ISODate }[] }): Promise<ID[]>;
  /** Removes pieces and everything that points at them. Refuses a piece with a post already out. */
  removePieces(ids: ID[]): Promise<RemovedRows>;
  /** Only an idea nothing has been made from. */
  removeIdea(id: ID): Promise<RemovedRows>;
  restoreRows(rows: RemovedRows): Promise<void>;
  /** One line of the idea's research (reading, needs, sources, sequel angles) added, changed, ticked or removed by hand. */
  editResearch(ideaId: ID, change: ResearchChange): Promise<void>;
  /** One thumbnail concept on a post added, changed or removed by hand. */
  editThumbnails(outputId: ID, op: ItemOp<NonNullable<Output['thumbnails']>[number]>): Promise<void>;
  /** Which lists the idea is filed under (lists that no longer exist are dropped). */
  setIdeaLists(ideaId: ID, listIds: ID[]): Promise<void>;
  createList(name: string): Promise<ID>;
  /** Removes a list (the agent's or the user's) and takes it off its ideas; the ideas stay. */
  removeList(id: ID): Promise<RemovedList>;
  /** Puts a removed list back on its ideas as they are now: renames, notes and filing done since stay. */
  restoreList(removed: RemovedList): Promise<void>;
  /** Sprint 4 Living Voice Corpus: capture Before->After diffs + Hook/CTA from a piece's script. */
  learnVoiceFromPiece(pieceId: ID): Promise<number>;
  togglePinVoiceExample(id: ID): Promise<void>;
  deleteVoiceExample(id: ID): Promise<void>;

  // the user decides, the agent's tool does the work (these return the receipt)
  resolveSlip(slipId: string, optionId: string): Promise<AgentChange>;
  /** "Make a shot list": runs set_shot_list on the script's filming notes. */
  makeShotList(pieceId: ID): Promise<AgentChange>;
  /** The teaser fix: reword the early post and add a task for the link (save_draft). */
  fixLinkOrder(outputId: ID): Promise<AgentChange>;
  /** "Paste a screenshot": the agent reads the 48-hour numbers (enter_results). Uses real vision in the Mac app, simulated in browser demo. */
  readScreenshot(pieceId: ID, filePath?: string): Promise<AgentChange | null>;

  /** Sends a line's comment to the agent; its reply is a suggested edit on that line. */
  sendComment(pieceId: ID, blockId: ID, commentId: ID): Promise<void>;

  // agent
  sendMessage(thread: string, text: string, options?: { retryMessageId?: ID }): Promise<void>; // the reply arrives via subscribe
  /** Phone: the Mac asleep holds the agent's replies; waking answers waiting messages in order. */
  setMacAsleep(asleep: boolean): Promise<void>;
  /**
   * Answer a card the agent offered in a message. A proposal: "make" (the ticked rows) or "dismissed"
   * (Not now). An overload: a `PlacementOption` id or "dismissed". The agent acts on it.
   */
  chooseOption(messageId: ID, optionId: 'make' | 'dismissed' | PlacementOption['id']): Promise<void>;
  /**
   * The user edits a row of a proposal card before approving it (no receipt). A new date or format
   * redoes its work days; a new format also resets where it goes. Refused once the card is answered.
   */
  updateProposalRow(messageId: ID, rowId: ID, patch: ProposalRowPatch): Promise<void>;
  /** Stop what the agent is doing in a thread (research). Nothing half-done is saved. */
  stopAgent(thread: string): Promise<void>;
  /** Deletes all messages and saved CLI session state for a chat thread. */
  deleteThread(thread: string): Promise<void>;
  undoChange(id: ID): Promise<void>;
  subscribe(listener: (event: DbEvent) => void): () => void;

  // dev & local API status
  getLocalApiStatus(): Promise<LocalApiStatus>;
  getAgentStatus(): Promise<AgentStatus>;
  getAllProviderStatuses(): Promise<Record<AgentProviderId, ProviderFullStatus>>;
  getProviderKeyStatus(provider: AgentProviderId): Promise<ProviderKeyStatus>;
  saveProviderApiKey(provider: AgentProviderId, apiKey: string): Promise<ProviderKeyStatus>;
  clearProviderApiKey(provider: AgentProviderId): Promise<void>;
  testProviderConnection(provider: AgentProviderId): Promise<ConnectionTestResult>;
  loginProviderCli(provider: AgentProviderId): Promise<ConnectionTestResult>;
  cancelProviderCliLogin(provider: AgentProviderId): Promise<void>;
  listProviderModels(provider: AgentProviderId, force?: boolean): Promise<ModelOption[]>;
  ingestSocialUrl(request: SocialIngestionRequest): Promise<SocialIngestionResult>;
  getSocialKeyStatus(): Promise<SocialKeyStatus>;
  saveSocialApiKey(apiKey: string): Promise<SocialKeyStatus>;
  clearSocialApiKey(): Promise<void>;
  testSocialApiConnection(): Promise<ConnectionTestResult>;
  getPhoneSyncStatus(): Promise<PhoneSyncStatus>;
  startPhonePairing(): Promise<PhonePairingInfo>;
  unpairPhone(): Promise<void>;
  resetDemo(mode: 'seed' | 'empty'): Promise<void>;
}
