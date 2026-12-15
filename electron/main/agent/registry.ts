import type { AgentStatus } from '../../../src/api/types';
import type { AgentProviderId } from '../../../src/domain/types';
import type { AgentMode, AgentProvider, AgentTurnRequest, AgentTurnResult } from './provider';

export interface ProviderRegistry {
  get(id: AgentProviderId | undefined): AgentProvider;
  checkStatus(id: AgentProviderId | undefined, mode: AgentMode): Promise<AgentStatus>;
  runTurn(id: AgentProviderId | undefined, req: AgentTurnRequest): Promise<AgentTurnResult>;
  stop(thread: string): void;
  listIds(): AgentProviderId[];
}

/**
 * Routes agent turns, stops, and status checks to the creator's chosen AI provider
 * (Claude Code, OpenAI Codex, or Google Antigravity).
 */
export function createProviderRegistry(
  providers: Partial<Record<AgentProviderId, AgentProvider>>,
  fallbackId: AgentProviderId = 'claude',
): ProviderRegistry {
  function get(id: AgentProviderId | undefined): AgentProvider {
    const key = id ?? fallbackId;
    const p = providers[key] ?? providers[fallbackId];
    if (!p) throw new Error(`Agent provider "${key}" is not configured.`);
    return p;
  }

  return {
    get,
    checkStatus: (id, mode) => get(id).checkStatus(mode),
    runTurn(id, req) {
      // Stop any in-flight turn across all providers on this thread so two providers never race.
      for (const p of Object.values(providers)) {
        p?.stop(req.thread);
      }
      return get(id).runTurn(req);
    },
    stop(thread: string) {
      for (const p of Object.values(providers)) {
        p?.stop(thread);
      }
    },
    listIds: () => Object.keys(providers) as AgentProviderId[],
  };
}
