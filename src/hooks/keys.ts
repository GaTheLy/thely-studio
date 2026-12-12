/** Every query key lives here. */
export const keys = {
  all: ['cde'] as const,
  snapshot: ['cde', 'snapshot'] as const,
  thread: (thread: string) => ['cde', 'thread', thread] as const,
  agentState: (thread: string) => ['agent-state', thread] as const,
  progress: (thread: string) => ['progress', thread] as const,
};
