import { timePart } from '../../domain/dates';
import { AGENT_TOOLS } from '../../domain/workspace';
import type { Db, ISODate } from '../../domain/types';
import { changesToday } from '../../domain/changes';
import { Text } from '../../ui';

/** Workspace > Setup > Advanced > "Show terminal": today's tool calls as log lines. Phase 1's agent is scripted. */
export function TerminalLog({ db, today }: { db: Db; today: ISODate }) {
  const calls = changesToday(db, today);
  return (
    <div className="flex flex-col gap-1">
      <Text variant="caption" tone="muted" mono>$ claude · cde-mcp ({AGENT_TOOLS.length} tools) · scripted demo agent</Text>
      {calls.length === 0 ? <Text variant="caption" tone="muted" mono>No tool calls yet today.</Text> : calls.map((c) => (
        <Text key={c.id} variant="caption" tone={c.undone ? 'faint' : 'secondary'} mono>
          {timePart(c.at)} {c.tool} → {c.summary} · {c.detail}{c.undone ? ' (undone)' : ''}
        </Text>
      ))}
    </div>
  );
}
