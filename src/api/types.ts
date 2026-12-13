import type {
  AgentChange, BriefKey, ChatMessage, Db, FootageFile, Format, ID, Platform, Idea, IdeaFormat, ISODate, ISODateTime, Output, Piece, PlanSlot, Result, ScriptBlock, Settings, Shot, Stage, Topic,
} from '../domain/types';
import type { ScriptChoice } from '../domain/workspace';

/** What the first-run page collects. */
export interface FirstRunAnswers {
  scriptChoice?: ScriptChoice;
  voice?: { audience: string; words: string[]; sample?: string };
  weeklyHours: number;
  daysOff: ISODate[];
  durations: Settings['durations'];
  topic?: { name: string; sources: string[] };
}

/** Live research, shown while it runs and never stored. */
export interface ResearchProgress { question: string; pagesRead: number; sources: { name: string; done: boolean }[] }

export type DbEvent =
  | { type: 'changed' }
  | { type: 'agent'; thread: string; state: 'idle' | 'working' }
  | { type: 'progress'; thread: string; progress: ResearchProgress | null };

/** Where the agent can move something to. A date for work blocks, a date and time for posts. */
export type RescheduleTarget = { kind: 'output'; id: ID; to: ISODateTime } | { kind: 'block'; id: ID; to: string };

/**
 * The only way the UI reads or changes data. Phase 1 is the in-memory mock;
 * the real backend implements the same interface later.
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
  /** The user's own "New piece". It starts in Queued with the format's template. */
  /**
   * The user's own piece, through the same handoff as an approved plan. Every piece belongs to
   * an idea: give `ideaId` (and the format), or leave it out to start a new idea with this title.
   */
  createPiece(input: { title: string; format: Format; platforms?: Platform[]; ideaId?: ID; ideaFormatId?: ID }): Promise<ID>;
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
  keepTake(shotId: ID, takeId: ID): Promise<void>;
  /** Editing the draft plan by hand. A new date or format redoes that slot's work days. */
  updatePlanSlot(planId: ID, slotId: ID, patch: Partial<PlanSlot>): Promise<void>;
  addPlanSlot(planId: ID, slot?: Partial<Omit<PlanSlot, 'id'>>): Promise<ID>;
  removePlanSlot(planId: ID, slotId: ID): Promise<void>;
  reorderPlanSlots(planId: ID, ids: ID[]): Promise<void>;
  setReminders(pieceId: ID): Promise<void>;
  markPosted(outputId: ID): Promise<void>;
  enterResult(r: Result): Promise<void>;
  toggleTask(id: ID): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  upsertTopic(topic: Partial<Topic> & { name: string }): Promise<ID>;
  deleteTopic(id: ID): Promise<void>;
  /** Saves the first-run answers in one go and marks first run done; `null` is "Skip for now". */
  finishFirstRun(answers: FirstRunAnswers | null): Promise<void>;

  // ideas (user writes)
  createIdea(input: { title: string; format: Format; pillarId?: ID; fromFindId?: ID }): Promise<ID>;
  updateIdea(id: ID, patch: Partial<Pick<Idea, 'title' | 'pillarId' | 'patternId'>>): Promise<void>;
  /** Another way to tell the idea, with its own brief. */
  addIdeaFormat(ideaId: ID, format: Format): Promise<ID>;
  updateIdeaFormat(ideaId: ID, formatId: ID, patch: Partial<Pick<IdeaFormat, 'platforms'>>): Promise<void>;
  /** Only a format still in the bank; one that's planned or a piece stays. */
  removeIdeaFormat(ideaId: ID, formatId: ID): Promise<void>;
  /** Typing in a brief field marks it user-edited for good: from then on the agent can only suggest. */
  updateBriefField(ideaId: ID, formatId: ID, key: BriefKey, text: string): Promise<void>;
  resolveBriefSuggestion(ideaId: ID, formatId: ID, key: BriefKey, accept: boolean): Promise<void>;
  pickHook(ideaId: ID, formatId: ID, optionId: ID): Promise<void>;
  toggleBriefItem(ideaId: ID, list: 'learnFrom' | 'needs', itemId: ID): Promise<void>;
  /** Adds one format of the idea to the draft plan, or starts a draft for the next week with room. Returns the plan id. */
  addIdeaToPlan(ideaId: ID, formatId: ID): Promise<ID>;

  // the user decides, the agent's tool does the work (these return the receipt)
  approvePlan(planId: ID): Promise<AgentChange>; // runs queue_plan
  resolveSlip(slipId: string, optionId: string): Promise<AgentChange>;
  /** "Make a shot list": runs set_shot_list on the script's filming notes. */
  makeShotList(pieceId: ID): Promise<AgentChange>;
  /** The teaser fix: reword the early post and add a task for the link (save_draft). */
  fixLinkOrder(outputId: ID): Promise<AgentChange>;
  /** "Paste a screenshot": the agent reads the 48-hour numbers (enter_results). Simulated in phase 1. */
  readScreenshot(pieceId: ID): Promise<AgentChange>;

  /** Sends a line's comment to the agent; its reply is a suggested edit on that line. */
  sendComment(pieceId: ID, blockId: ID, commentId: ID): Promise<void>;

  // agent
  sendMessage(thread: string, text: string): Promise<void>; // the reply arrives via subscribe
  /** Answer a choice the agent offered in a message ("dismissed" for Not now). The agent acts on it. */
  chooseOption(messageId: ID, optionId: string): Promise<void>;
  /** Stop what the agent is doing in a thread (research). Nothing half-done is saved. */
  stopAgent(thread: string): Promise<void>;
  undoChange(id: ID): Promise<void>;
  subscribe(listener: (event: DbEvent) => void): () => void;

  // dev
  resetDemo(mode: 'seed' | 'empty'): Promise<void>;
}
