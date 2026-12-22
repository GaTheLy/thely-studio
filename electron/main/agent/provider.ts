import type { AgentActivity, AgentStatus } from '../../../src/api/types';
import type { AgentEffort, AgentProviderId } from '../../../src/domain/types';

export type AgentMode = 'plan' | 'api-key';

export interface AgentTurnUsage {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  provider: AgentProviderId;
  mode: AgentMode;
  model?: string;
}

export interface AgentTurnRequest {
  thread: string;
  prompt: string;
  mode: AgentMode;
  model?: string;
  effort?: AgentEffort;
  /** A picture for this turn: its path from `stageScreenshot`, inside the agent workspace. */
  image?: string;
  onActivity?: (activity: AgentActivity) => void;
}

export interface AgentTurnResult {
  text: string;
  changeIds: string[];
  usage?: AgentTurnUsage;
}

/**
 * Multi-provider agent interface (T3 Code pattern).
 * Implemented by the Claude, Codex and Antigravity CLI providers and by DirectApiProvider (API keys).
 * All of them run the same named CDE tools.
 */
export interface AgentProvider {
  readonly id: string;
  checkStatus(mode: AgentMode): Promise<AgentStatus>;
  runTurn(req: AgentTurnRequest): Promise<AgentTurnResult>;
  stop(thread: string): void;
}
