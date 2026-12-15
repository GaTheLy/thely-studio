import type { AgentActivity, AgentStatus } from '../../../src/api/types';

export type AgentMode = 'plan' | 'api-key';

export interface AgentTurnRequest {
  thread: string;
  prompt: string;
  mode: AgentMode;
  onActivity?: (activity: AgentActivity) => void;
}

export interface AgentTurnResult {
  text: string;
  changeIds: string[];
}

/**
 * Multi-provider agent interface (T3 Code pattern).
 * Phase 3 ships ClaudeProvider; Phase 3b adds CodexProvider and GeminiProvider
 * behind this exact same contract, sharing cde-mcp and all 17 CDE tools.
 */
export interface AgentProvider {
  readonly id: string;
  checkStatus(mode: AgentMode): Promise<AgentStatus>;
  runTurn(req: AgentTurnRequest): Promise<AgentTurnResult>;
  stop(thread: string): void;
}
