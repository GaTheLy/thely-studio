import type { ISODate } from '../domain/types';
import type { CdeApi, DbEvent } from './types';

/** Every async CdeApi method that can be invoked across the Electron IPC bridge. */
export type CdeCallMethod = Exclude<keyof CdeApi, 'today' | 'subscribe'>;

/**
 * Compile-time-checked allowlist of IPC methods.
 * If a method is added to or removed from CdeApi, TypeScript fails here until it is listed.
 */
const METHOD_MAP: Record<CdeCallMethod, true> = {
  getSnapshot: true,
  getThread: true,
  updatePiece: true,
  moveStage: true,
  updateOutput: true,
  resolveOutputSuggestion: true,
  addTask: true,
  addOutput: true,
  removeOutput: true,
  moveOutput: true,
  moveBlock: true,
  updateScriptBlock: true,
  insertScriptBlock: true,
  deleteScriptBlock: true,
  setScriptStyle: true,
  reorderScriptBlocks: true,
  addComment: true,
  removeComment: true,
  pickScriptHook: true,
  resolveSuggestion: true,
  reviewChanges: true,
  replaceScriptBlocks: true,
  restoreVersion: true,
  upsertShot: true,
  reorderShots: true,
  deleteShot: true,
  linkClip: true,
  unlinkTake: true,
  matchFiles: true,
  chooseFolder: true,
  chooseMediaFile: true,
  chooseReferenceFile: true,
  learnVoiceFromPiece: true,
  togglePinVoiceExample: true,
  deleteVoiceExample: true,
  saveExport: true,
  exportCapCutFolder: true,
  printHtml: true,
  keepTake: true,
  setReminders: true,
  markPosted: true,
  enterResult: true,
  toggleTask: true,
  updateSettings: true,
  upsertTopic: true,
  deleteTopic: true,
  checkResearch: true,
  deleteFind: true,
  clearUnusedFinds: true,
  finishFirstRun: true,
  createIdea: true,
  recordTake: true,
  saveFind: true,
  updateIdea: true,
  makeIt: true,
  removePieces: true,
  removeIdea: true,
  restoreRows: true,
  editResearch: true,
  editThumbnails: true,
  setIdeaLists: true,
  createList: true,
  removeList: true,
  restoreList: true,
  resolveSlip: true,
  makeShotList: true,
  fixLinkOrder: true,
  readScreenshot: true,
  sendComment: true,
  sendMessage: true,
  setMacAsleep: true,
  chooseOption: true,
  updateProposalRow: true,
  stopAgent: true,
  deleteThread: true,
  undoChange: true,
  getLocalApiStatus: true,
  getAgentStatus: true,
  getAllProviderStatuses: true,
  getProviderKeyStatus: true,
  saveProviderApiKey: true,
  clearProviderApiKey: true,
  testProviderConnection: true,
  loginProviderCli: true,
  cancelProviderCliLogin: true,
  listProviderModels: true,
  ingestSocialUrl: true,
  getSocialKeyStatus: true,
  saveSocialApiKey: true,
  clearSocialApiKey: true,
  testSocialApiConnection: true,
  getPhoneSyncStatus: true,
  startPhonePairing: true,
  unpairPhone: true,
  resetDemo: true,
};

export const CDE_CALL_METHODS = Object.keys(METHOD_MAP) as CdeCallMethod[];

export function isCdeCallMethod(method: string): method is CdeCallMethod {
  return Object.prototype.hasOwnProperty.call(METHOD_MAP, method);
}

/** The narrow surface exposed to renderer windows by electron/preload/index.ts. */
export interface CdeBridge {
  platform: string;
  today(): ISODate;
  call<M extends CdeCallMethod>(method: M, args: Parameters<CdeApi[M]>): Promise<Awaited<ReturnType<CdeApi[M]>>>;
  on(listener: (event: DbEvent) => void): () => void;
  /** Resolves a dropped File object to its real Mac path via Electron webUtils. */
  pathForFile(file: File): string;
}

declare global {
  interface Window {
    cde?: CdeBridge;
  }
}
