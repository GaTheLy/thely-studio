import { Archive, Plus } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { STAGE_NAMES, archivedPublished, boardColumns, canMoveStage, nextStage, stageFlow } from '../../domain/board';
import { changedToday } from '../../domain/changes';
import { familyOf } from '../../domain/format';
import { STAGES, type FormatFamily, type Piece, type Stage } from '../../domain/types';
import { useDb, useToday } from '../../hooks/useDb';
import { useChangeLink } from '../../shell/useChangeLink';
import { useToast } from '../../shell/Toasts';
import { Button, EmptyState, Kbd, LoadError, PageHeader, Segmented, Skeleton, Text } from '../../ui';
import { NewIdeaSheet } from '../ideas/NewIdeaSheet';
import { BoardColumn } from './BoardColumn';
import { applyColumnOrder, loadBoardOrder, placeInColumn, saveBoardOrder, type BoardOrder } from './boardOrder';
import { NextSevenDays } from './NextSevenDays';
import { PieceCard } from './PieceCard';
import { PublishedArchiveSheet } from './PublishedArchiveSheet';
import { useBoardDrag } from './useBoardDrag';
import { useMoveWithUndo } from './useMoveWithUndo';

type Filter = FormatFamily | 'all';

export function BoardScreen() {
  const db = useDb();
  const today = useToday();
  const moveStage = useMoveWithUndo();
  const toast = useToast();
  const link = useChangeLink();
  const [filter, setFilter] = useState<Filter>('all');
  const [creating, setCreating] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [boardOrder, setBoardOrder] = useState<BoardOrder>(() => loadBoardOrder());
  const scrollRef = useRef<HTMLDivElement>(null);

  const data = db.data;
  const all = data ? Object.values(data.pieces) : [];
  const rawCols = data ? boardColumns(all, Object.values(data.outputs), today) : null;
  const shown = useCallback((p: Piece) => filter === 'all' || familyOf(p.format) === filter, [filter]);

  const orderedCols = rawCols
    ? (Object.fromEntries(
        STAGES.map((s) => [s, applyColumnOrder(rawCols[s], boardOrder[s])]),
      ) as Record<Stage, Piece[]>)
    : null;

  const updateColumnOrder = useCallback(
    (stage: Stage, pieceId: string, targetIndex: number, removeFromStage?: Stage) => {
      if (!orderedCols) return;
      const visibleIds = orderedCols[stage].filter(shown).map((p) => p.id);
      const allIds = orderedCols[stage].map((p) => p.id);

      // Map targetIndex from the currently visible (filtered) list into the full column order.
      let fullTargetIndex = targetIndex;
      if (filter !== 'all') {
        const filteredWithout = visibleIds.filter((id) => id !== pieceId);
        const anchorId = filteredWithout[targetIndex];
        const allWithout = allIds.filter((id) => id !== pieceId);
        fullTargetIndex = anchorId ? allWithout.indexOf(anchorId) : allWithout.length;
      }

      const nextTargetIds = placeInColumn(allIds, pieceId, fullTargetIndex);
      const nextOrder: BoardOrder = { ...boardOrder, [stage]: nextTargetIds };
      if (removeFromStage && removeFromStage !== stage) {
        nextOrder[removeFromStage] = orderedCols[removeFromStage]
          .map((p) => p.id)
          .filter((id) => id !== pieceId);
      }
      setBoardOrder(nextOrder);
      saveBoardOrder(nextOrder);
    },
    [boardOrder, filter, orderedCols, shown],
  );

  // Stages flow like a waterfall: one step forward at a time, back to any earlier one.
  const setStage = useCallback(
    (piece: Piece, stage: Stage) => {
      if (piece.stage === stage) return;
      if (!canMoveStage(piece, stage)) {
        const next = nextStage(piece);
        toast({
          text: next
            ? `"${piece.title}" goes to ${STAGE_NAMES[next]} next. Stages go one at a time.`
            : `"${piece.title}" is already out.`,
        });
        return;
      }
      moveStage.move(piece, stage);
      setTimeout(() => document.getElementById(`card-${piece.id}`)?.focus(), 50);
    },
    [moveStage, toast],
  );

  const handleDrop = useCallback(
    (piece: Piece, targetStage: Stage, targetIndex: number) => {
      if (targetStage === piece.stage) {
        updateColumnOrder(targetStage, piece.id, targetIndex);
        return;
      }
      if (!canMoveStage(piece, targetStage)) return;
      updateColumnOrder(targetStage, piece.id, targetIndex, piece.stage);
      moveStage.move(piece, targetStage);
    },
    [moveStage, updateColumnOrder],
  );

  const handleRejectedDrop = useCallback(
    (piece: Piece, targetStage: Stage) => {
      if (targetStage === piece.stage) return;
      const flow = stageFlow(piece);
      if (!flow.includes(targetStage)) {
        toast({ text: `"${piece.title}" skips ${STAGE_NAMES[targetStage]}.` });
        return;
      }
      const next = nextStage(piece);
      toast({
        text: next
          ? `"${piece.title}" goes to ${STAGE_NAMES[next]} next. Stages go one at a time.`
          : `"${piece.title}" is already out.`,
      });
    },
    [toast],
  );

  const { activeDrag, handleCardPointerDown, shouldSuppressClick } = useBoardDrag({
    scrollRef,
    onDrop: handleDrop,
    onRejectedDrop: handleRejectedDrop,
  });

  if (!data || !orderedCols) {
    return db.isError ? <LoadError /> : <Skeleton rows={10} label="Loading the board" />;
  }

  const onBoard = Object.values(orderedCols).flat();
  const archived = archivedPublished(all, Object.values(data.outputs), today);
  const visible = onBoard.filter(shown);
  const posts = Object.values(data.outputs).filter((o) => visible.some((p) => p.id === o.pieceId)).length;
  const count = (f: FormatFamily) => onBoard.filter((p) => familyOf(p.format) === f).length;
  const marks = changedToday(data, today);

  const step = (piece: Piece, dir: -1 | 1) => {
    const flow = stageFlow(piece);
    const next = flow[flow.indexOf(piece.stage) + dir];
    if (next) setStage(piece, next);
  };

  const reorder = (piece: Piece, dir: -1 | 1) => {
    const colVisible = orderedCols[piece.stage].filter(shown);
    const idx = colVisible.findIndex((p) => p.id === piece.id);
    if (idx < 0) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= colVisible.length) return;
    updateColumnOrder(piece.stage, piece.id, targetIdx);
    setTimeout(() => document.getElementById(`card-${piece.id}`)?.focus(), 50);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Board"
        meta={`${visible.length} ${visible.length === 1 ? 'piece' : 'pieces'} · ${posts} ${posts === 1 ? 'post' : 'posts'}`}
        actions={
          <div className="flex items-center gap-3">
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
            {/* Every piece comes from an idea, so the board's way in is a new idea (with "Make it now"). */}
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>New idea</Button>
          </div>
        }
      />

      {onBoard.length === 0 ? (
        <EmptyState>Nothing on the board yet. Add a new idea and make it, or open one in Ideas and press Make it.</EmptyState>
      ) : (
        <>
          <NextSevenDays db={data} today={today} family={filter} marks={marks} />
          <div className="flex flex-col gap-3">
            {/* Readable swimlanes with horizontal scroll so titles never awkwardly hyphenate. */}
            <div
              ref={scrollRef}
              className="grid grid-flow-col items-stretch board-swimlanes gap-3 overflow-x-auto pb-4 px-1.5 -mx-1.5"
            >
              {STAGES.map((s) => (
                <BoardColumn
                  key={s}
                  stage={s}
                  pieces={orderedCols[s].filter(shown)}
                  db={data}
                  today={today}
                  marks={marks}
                  activeDrag={activeDrag}
                  onSelectChange={link.select}
                  onStep={step}
                  onReorder={reorder}
                  onCardPointerDown={handleCardPointerDown}
                  shouldSuppressClick={shouldSuppressClick}
                  footer={
                    s === 'published' && archived.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setArchiveOpen(true)}
                        className="flex items-center justify-center gap-1.5 rounded-card border border-dashed border-line-strong px-3 py-2 text-caption text-ink-3 transition-colors hover:border-ink-3 hover:bg-raised hover:text-ink"
                      >
                        <Archive className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>View {archived.length} older published</span>
                      </button>
                    ) : undefined
                  }
                />
              ))}
            </div>
            <Text variant="caption" tone="muted">
              Drag a card up, down, or to another column, or focus its title and press <Kbd>Alt</Kbd> <Kbd>←</Kbd> <Kbd>→</Kbd> <Kbd>↑</Kbd> <Kbd>↓</Kbd>.
            </Text>
          </div>
        </>
      )}

      {activeDrag &&
        createPortal(
          <div
            className="fixed top-0 left-0 z-50 pointer-events-none"
            style={{
              width: activeDrag.width,
              transform: `translate3d(${activeDrag.clientX - activeDrag.offsetX}px, ${activeDrag.clientY - activeDrag.offsetY}px, 0) rotate(1.25deg) scale(1.02)`,
              willChange: 'transform',
            }}
          >
            <PieceCard
              piece={activeDrag.piece}
              db={data}
              today={today}
              changeId={marks.get(activeDrag.piece.id)}
              onSelectChange={link.select}
              onStep={step}
              isOverlay
            />
          </div>,
          document.body,
        )}

      <PublishedArchiveSheet db={data} pieces={archived} open={archiveOpen} onClose={() => setArchiveOpen(false)} />
      <NewIdeaSheet db={data} open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
