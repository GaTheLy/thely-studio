import { Plus } from 'lucide-react';
import { useState } from 'react';
import { STAGE_NAMES, boardColumns, canMoveStage, nextStage, stageFlow } from '../../domain/board';
import { changedToday } from '../../domain/changes';
import { familyOf } from '../../domain/format';
import { STAGES, type FormatFamily, type Piece } from '../../domain/types';
import { useDb, useMoveStage, useToday } from '../../hooks/useDb';
import { useChangeLink } from '../../shell/useChangeLink';
import { useToast } from '../../shell/Toasts';
import { Button, EmptyState, Kbd, PageHeader, Segmented, Skeleton, Text } from '../../ui';
import { BoardColumn } from './BoardColumn';
import { NewPieceSheet } from './NewPieceSheet';
import { NextSevenDays } from './NextSevenDays';

type Filter = FormatFamily | 'all';

export function BoardScreen() {
  const db = useDb();
  const today = useToday();
  const moveStage = useMoveStage();
  const toast = useToast();
  const link = useChangeLink();
  const [filter, setFilter] = useState<Filter>('all');
  const [creating, setCreating] = useState(false);

  if (!db.data) return <Skeleton rows={10} label="Loading the board" />;
  const data = db.data;
  const all = Object.values(data.pieces);
  const cols = boardColumns(all, Object.values(data.outputs), today);
  const onBoard = Object.values(cols).flat();
  const shown = (p: Piece) => filter === 'all' || familyOf(p.format) === filter;
  const visible = onBoard.filter(shown);
  const posts = Object.values(data.outputs).filter((o) => visible.some((p) => p.id === o.pieceId)).length;
  const count = (f: FormatFamily) => onBoard.filter((p) => familyOf(p.format) === f).length;
  const marks = changedToday(data, today);

  // Stages flow like a waterfall: one step forward at a time, back to any earlier one.
  const setStage = (piece: Piece, stage: Piece['stage']) => {
    if (piece.stage === stage) return;
    if (!canMoveStage(piece, stage)) {
      const next = nextStage(piece);
      toast({ text: next ? `"${piece.title}" goes to ${STAGE_NAMES[next]} next. Stages go one at a time.` : `"${piece.title}" is already out.` });
      return;
    }
    const prev = piece.stage;
    moveStage.mutate({ id: piece.id, stage });
    setTimeout(() => document.getElementById(`card-${piece.id}`)?.focus(), 50);
    toast({ text: `"${piece.title}" moved to ${STAGE_NAMES[stage]}.`, undo: () => moveStage.mutate({ id: piece.id, stage: prev }) });
  };
  const step = (piece: Piece, dir: -1 | 1) => {
    const flow = stageFlow(piece);
    const next = flow[flow.indexOf(piece.stage) + dir];
    if (next) setStage(piece, next);
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Board"
        meta={`${visible.length} pieces · ${posts} posts`}
        actions={
          <>
            <Segmented<Filter>
              label="Format"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All', count: onBoard.length },
                { value: 'video', label: 'Video', count: count('video') },
                { value: 'article', label: 'Article', count: count('article') },
                { value: 'photo', label: 'Photo', count: count('photo') },
              ]}
            />
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>New piece</Button>
          </>
        }
      />

      {onBoard.length === 0 ? (
        <EmptyState>Nothing on the board yet. Approve a plan in Ideas, or add a piece with New piece.</EmptyState>
      ) : (
        <>
          <NextSevenDays db={data} today={today} family={filter} marks={marks} />
          <div className="flex flex-col gap-3">
            {/* All six stages share the width; no sideways scrolling. */}
            <div className="grid grid-cols-6 gap-3 pb-4">
              {STAGES.map((s) => (
                <BoardColumn
                  key={s}
                  stage={s}
                  pieces={cols[s].filter(shown)}
                  db={data}
                  today={today}
                  marks={marks}
                  onSelectChange={link.select}
                  onStep={step}
                  onDropItem={(item) => {
                    const p = item.kind === 'piece' ? data.pieces[item.id] : undefined;
                    if (p) setStage(p, s);
                  }}
                />
              ))}
            </div>
            <Text variant="caption" tone="muted">
              Drag a card to another column, or focus its title and press <Kbd>Alt</Kbd> <Kbd>←</Kbd> <Kbd>→</Kbd>.
            </Text>
          </div>
        </>
      )}
      <NewPieceSheet db={data} open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
