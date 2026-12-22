import type { AgentStatus } from '../../../src/api/types';
import type { AgentProviderId } from '../../../src/domain/types';
import type { AgentMode, AgentProvider, AgentTurnRequest, AgentTurnResult } from './provider';

export interface ProviderRegistry {
  get(id: AgentProviderId | undefined, mode?: AgentMode): AgentProvider;
  checkStatus(id: AgentProviderId | undefined, mode: AgentMode): Promise<AgentStatus>;
  runTurn(id: AgentProviderId | undefined, req: AgentTurnRequest): Promise<AgentTurnResult>;
  stop(thread: string): void;
  /** Stops every running turn. For quitting the app. */
  stopAll(): void;
  listIds(): AgentProviderId[];
}

/**
 * Routes agent turns, stops, and status checks to the creator's chosen AI provider
 * (Claude, OpenAI, or Gemini). When `mode === 'api-key'` and a direct HTTPS provider is
 * registered, runs directly without requiring any terminal CLI binary.
 */
export function createProviderRegistry(
  providers: Partial<Record<AgentProviderId, AgentProvider>>,
  fallbackId: AgentProviderId = 'claude',
  directProviders: Partial<Record<AgentProviderId, AgentProvider>> = {},
): ProviderRegistry {
  function get(id: AgentProviderId | undefined, mode: AgentMode = 'plan'): AgentProvider {
    const key = id ?? fallbackId;
    if (mode === 'api-key' && directProviders[key]) {
      return directProviders[key];
    }
    const p = providers[key] ?? providers[fallbackId];
    if (!p) throw new Error(`Agent provider "${key}" is not configured.`);
    return p;
  }

  const threads = new Set<string>();
  function stop(thread: string) {
    for (const p of [...Object.values(providers), ...Object.values(directProviders)]) p?.stop(thread);
  }

  return {
    get,
    checkStatus: (id, mode) => get(id, mode).checkStatus(mode),
    runTurn(id, req) {
      // Stop any in-flight turn across all providers on this thread so two providers never race.
      stop(req.thread);
      threads.add(req.thread);
      return get(id, req.mode).runTurn(req);
    },
    stop,
    stopAll: () => threads.forEach(stop),
    listIds: () => Object.keys(providers) as AgentProviderId[],
  };
}
