import { Link } from 'react-router';
import { boardColumns, canMoveStage, cardMeta, STAGE_NAMES } from '../domain/board';
import { changedToday } from '../domain/changes';
import { familyOf } from '../domain/format';
import { caretPath } from '../domain/phone';
import { STAGES } from '../domain/types';
import { useDb, useToday } from '../hooks/useDb';
import { useMoveWithUndo } from '../screens/board/useMoveWithUndo';
import { AgentCaret, EmptyState, FormatDot, LoadError, Select, Skeleton, Text } from '../ui';

/** The Board tab: the six stages stacked, each piece with a "Move to…" menu in place of dragging. */
export function BoardScreen() {
  const db = useDb();
  const today = useToday();
  const stage = useMoveWithUndo();
  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={8} label="Loading the board" />;
  const data = db.data;
  const cols = boardColumns(Object.values(data.pieces), Object.values(data.outputs), today);
  const marks = changedToday(data, today);

  return (
    <div className="flex flex-col gap-6">
      <Text as="h1" variant="section">Board</Text>
      {STAGES.every((s) => cols[s].length === 0) ? (
        <EmptyState>Nothing on the board yet. Open an idea in Ideas and press Make it.</EmptyState>
      ) : STAGES.map((s) => (
        <section key={s} aria-label={STAGE_NAMES[s]} className="flex flex-col gap-1">
          <div className="flex items-baseline gap-2">
            <Text as="h2" variant="card">{STAGE_NAMES[s]}</Text>
            <Text as="span" variant="caption" tone="muted" mono>{cols[s].length}</Text>
          </div>
          {cols[s].length > 0 && (
            <ul className="flex flex-col">
              {cols[s].map((p) => {
                const changeId = marks.get(p.id);
                return (
                  <li key={p.id} className="flex items-center gap-3">
                    <Link to={`/m/pieces/${p.id}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control py-1 hover:bg-hover">
                      <FormatDot family={familyOf(p.format)} />
                      <span className="flex min-w-0 flex-col">
                        <Text as="span" variant="small">{p.title}</Text>
                        <Text as="span" variant="caption" tone="muted" mono>{cardMeta(p, data)}</Text>
                      </span>
                    </Link>
                    {changeId && <AgentCaret to={caretPath(data, changeId, p.id)} />}
                    <div className="w-32 shrink-0">
                      <Select aria-label={`Move "${p.title}" to another stage`} value="" disabled={stage.pending} onChange={(e) => { const to = STAGES.find((x) => x === e.target.value); if (to) stage.move(p, to); }}>
                        <option value="" disabled>Move to…</option>
                        {STAGES.filter((x) => canMoveStage(p, x)).map((x) => <option key={x} value={x}>{STAGE_NAMES[x]}</option>)}
                      </Select>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
