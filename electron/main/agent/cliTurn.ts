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

/** The CLI no longer has the saved session. Checked first: a CLI can print other warnings next to it. */
const SESSION_GONE = /no (conversation|rollout|session) found|(conversation|session|thread)\b.{0,80}\bnot found/i;

/** Problems that pass on their own (or once the creator signs in). The conversation is fine, so it's kept. */
const WILL_PASS = new RegExp(
  [
    '\\b(401|403|408|429|5\\d\\d)\\b',
    'rate.?limit|usage limit|hit your|spend(ing)? (cap|limit)|quota|out of credits|overloaded|at capacity|high demand|temporarily',
    'time[d ]*out|ETIMEDOUT|ECONN|ENOTFOUND|EAI_AGAIN|network|internet|offline|fetch failed|unable to connect|reach the API|connection (error|failed|refused|reset|closed)|stream disconnected',
    'unauthorized|\\bo?auth|\\blog ?in\\b|sign(ed)? ?(in|out)',
  ].join('|'),
  'i',
);

const startFresh = (err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  return SESSION_GONE.test(message) || !WILL_PASS.test(message);
};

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

  // Stop answers at once; the CLI has been told to end and may take a second or two over it.
  const aborted = new Promise<never>((_, reject) => {
    abort.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  });

  try {
    let resume = store.getAgentSession(thread, provider);
    for (;;) {
      try {
        const run = await Promise.race([execute(resume, { signal: abort.signal, abort, saved }), aborted]);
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
        if (!resume || !startFresh(err)) throw new Error(translate(err), { cause: err });
        store.clearAgentSession(thread);
        resume = undefined;
      }
    }
  } finally {
    if (running.get(thread) === abort) running.delete(thread);
  }
}
