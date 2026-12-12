import type { ISODate } from '../../domain/types';
import type { CdeApi } from '../types';
import { createAgent } from './agent';
import { MOCK_TODAY, mockNow } from './clock';
import { createStore, newId } from './store';
import { queuePlan, resolveSlip } from './tools';
import { userWrites } from './writes';
import { ideaWrites } from './writesIdeas';

export interface MockOptions {
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  /** ms range for every call, so loading states are real. [0, 0] in tests. */
  latency?: [number, number];
  /** ms range before the agent replies. */
  agentDelay?: [number, number];
  today?: ISODate;
}

const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());
const between = ([lo, hi]: [number, number]) => () => sleep(lo + Math.random() * (hi - lo));

export function createMockApi(opts: MockOptions = {}): CdeApi {
  const today = opts.today ?? MOCK_TODAY;
  const store = createStore(opts.storage);
  const wait = between(opts.latency ?? [150, 400]);
  const fastAgent = opts.agentDelay?.[1] === 0;
  const agent = createAgent(store, { think: between(opts.agentDelay ?? [600, 1200]), chunk: between(fastAgent ? [0, 0] : [250, 250]), step: between(fastAgent ? [0, 0] : [350, 650]), today });
  const writes = { ...userWrites(store), ...ideaWrites(store) };
  const delayed =
    <A extends unknown[], R>(fn: (...a: A) => R) =>
    async (...a: A): Promise<R> => {
      await wait();
      return fn(...a);
    };

  agent.morning();

  return {
    today: () => today,
    getSnapshot: delayed(() => store.snapshot()),
    // Messages are append-only, so insertion order is conversation order.
    getThread: delayed((thread: string) => Object.values(store.snapshot().messages).filter((m) => m.thread === thread)),

    ...Object.fromEntries(Object.entries(writes).map(([k, fn]) => [k, delayed(fn as (...a: unknown[]) => unknown)])) as {
      [K in keyof typeof writes]: (...a: Parameters<(typeof writes)[K]>) => Promise<ReturnType<(typeof writes)[K]>>;
    },

    approvePlan: delayed((planId: string) => queuePlan(store, planId)),
    resolveSlip: delayed((slipId: string, optionId: string) => resolveSlip(store, slipId, optionId, today)),

    sendMessage: delayed((thread: string, text: string) => {
      store.write((tx) => {
        const id = newId('msg');
        tx.put('messages', id, { id, thread, role: 'user', text, changeIds: [], at: mockNow() });
      });
      void agent.reply(thread, text);
    }),
    chooseOption: delayed((messageId: string, optionId: string) => {
      const choice = store.read().messages[messageId]?.choice;
      if (!choice || choice.resolved) throw new Error('That choice is already made.');
      void agent.choose(messageId, optionId);
    }),
    stopAgent: delayed((thread: string) => agent.stop(thread)),
    undoChange: delayed((id: string) => store.undo(id)),
    subscribe: (listener) => store.subscribe(listener),
    resetDemo: delayed((mode: 'seed' | 'empty') => {
      store.reset(mode);
      agent.morning();
    }),
  };
}
