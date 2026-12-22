import type { AgentProviderId } from '../../../src/domain/types';
import type { SqliteStore } from '../db/sqliteStore';
import type { AgentTurnRequest, AgentTurnResult } from './provider';

export interface CliRun {
  text: string;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
}

export interface CliRunContext {
  signal: AbortSignal;
  /** For the Claude SDK, which takes the controller itself. */
  abort: AbortController;
  /** True once this turn has changed something or posted a card. */
  saved: () => boolean;
}

/** Problems that pass on their own (or once the creator signs in). The conversation is fine, so it's kept. */
const WILL_PASS =
  /\b(401|403|408|429|5\d\d)\b|rate.?limit|usage limit|quota|overloaded|time[d ]*out|ETIMEDOUT|ECONN|ENOTFOUND|network|fetch failed|unauthorized|\bauth|\blog ?in\b|signed out/i;

/**
 * One turn on a CLI plan (Claude Code, Codex or Antigravity), continuing the thread's saved session.
 * If that session is gone or broken, it starts a fresh one, but only when this turn hasn't saved anything:
 * running it again would save everything twice.
 */
export async function runCliTurn(opts: {
  store: SqliteStore;
  provider: AgentProviderId;
  running: Map<string, AbortController>;
  req: AgentTurnRequest;
  execute: (resumeSessionId: string | undefined, ctx: CliRunContext) => Promise<CliRun>;
  translate: (err: unknown) => string;
}): Promise<AgentTurnResult> {
  const { store, provider, running, req, execute, translate } = opts;
  const { thread } = req;

  // A new turn replaces one still running in the same thread, so two never race.
  running.get(thread)?.abort();
  const abort = new AbortController();
  running.set(thread, abort);
  req.onActivity?.({ phase: 'thinking', label: 'Thinking…' });

  const agentMessages = () => Object.values(store.read().messages).filter((m) => m.thread === thread && m.role === 'agent').length;
  const messagesBefore = agentMessages();
  const changesBefore = new Set(Object.keys(store.read().changes));
  const changeIds = () => Object.keys(store.read().changes).filter((id) => !changesBefore.has(id));
  const postedCard = () => agentMessages() > messagesBefore;
  const saved = () => changeIds().length > 0 || postedCard();
  const stopped = (): AgentTurnResult => ({ text: changeIds().length ? 'Stopped.' : '', changeIds: changeIds() });

  try {
    let resume = store.getAgentSession(thread, provider);
    for (;;) {
      try {
        const run = await execute(resume, { signal: abort.signal, abort, saved });
        if (abort.signal.aborted) return stopped();
        return {
          text: run.text.trim() || (changeIds().length ? 'Done.' : postedCard() ? '' : 'No reply received.'),
          changeIds: changeIds(),
          usage: {
            inputTokens: run.inputTokens,
            outputTokens: run.outputTokens,
            ...(run.cachedInputTokens > 0 ? { cachedInputTokens: run.cachedInputTokens } : {}),
            provider,
            mode: req.mode,
          },
        };
      } catch (err) {
        if (abort.signal.aborted) return stopped();
        if (saved()) return { text: `I stopped partway: ${translate(err)}`, changeIds: changeIds() };
        if (!resume || WILL_PASS.test(err instanceof Error ? err.message : String(err))) throw new Error(translate(err), { cause: err });
        store.clearAgentSession(thread);
        resume = undefined;
      }
    }
  } finally {
    if (running.get(thread) === abort) running.delete(thread);
  }
}
