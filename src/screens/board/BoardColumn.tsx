import { motion } from 'motion/react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { canMoveStage, nextStage, STAGE_NAMES, stageFlow } from '../../domain/board';
import type { Db, ISODate, Piece, Stage } from '../../domain/types';
import { Text } from '../../ui';
import { PieceCard } from './PieceCard';
import type { ActiveBoardDrag } from './useBoardDrag';

const HINTS: Record<Stage, string> = {
  queued: 'Made from an idea, not started yet',
  writing: 'Scripting, outline, drafting',
  production: 'Shot list and shooting',
  editing: 'Cutting, captions and exports',
  scheduled: 'Ready. Reminders are set on your phone.',
  published: 'Last 7 days · add numbers after 48 hours',
};

const CARD_SPRING = { type: 'spring' as const, stiffness: 520, damping: 38, mass: 0.6 };

export function BoardColumn(props: {
  stage: Stage;
  pieces: Piece[];
  db: Db;
  today: ISODate;
  marks: Map<string, string>;
  activeDrag: ActiveBoardDrag | null;
  onSelectChange: (id: string) => void;
  onStep: (piece: Piece, step: -1 | 1) => void;
  onReorder: (piece: Piece, dir: -1 | 1) => void;
  onCardPointerDown: (piece: Piece, e: ReactPointerEvent<HTMLDivElement>) => void;
  shouldSuppressClick: () => boolean;
  footer?: ReactNode;
}) {
  const { stage, pieces, activeDrag } = props;

  const isOrigin = activeDrag?.piece.stage === stage;
  const isValidTarget = activeDrag ? isOrigin || canMoveStage(activeDrag.piece, stage) : false;
  const isHovered = activeDrag?.overStage === stage;
  const isHoveredValid = Boolean(isHovered && activeDrag?.overValid);
  const isHoveredLocked = Boolean(isHovered && !activeDrag?.overValid);
  const isLockedDuringDrag = Boolean(activeDrag && !isValidTarget);

  // Build inline lock hint if user hovers a locked column while dragging.
  let lockedBadge: string | null = null;
  if (isHoveredLocked && activeDrag) {
    const flow = stageFlow(activeDrag.piece);
    if (!flow.includes(stage)) {
      lockedBadge = 'Skipped';
    } else {
      const next = nextStage(activeDrag.piece);
      lockedBadge = next ? `Next: ${STAGE_NAMES[next]}` : 'Already out';
    }
  }

  // Filter out the dragged card from its origin list, and compute where to show the live slot.
  const remaining = activeDrag ? pieces.filter((p) => p.id !== activeDrag.piece.id) : pieces;
  const showSlotHere =
    activeDrag !== null &&
    (isHoveredValid || (isOrigin && !(activeDrag.overStage && activeDrag.overValid)));

  let slotIndex = 0;
  if (showSlotHere && activeDrag) {
    if (isHoveredValid) {
      slotIndex = Math.max(0, Math.min(activeDrag.overIndex, remaining.length));
    } else {
      // Keep the slot at its original position when hovering outside valid targets
      const origIdx = pieces.findIndex((p) => p.id === activeDrag.piece.id);
      slotIndex = origIdx >= 0 ? Math.min(origIdx, remaining.length) : remaining.length;
    }
  }

  const laneClass = isHoveredValid
    ? 'bg-raised/60 border border-transparent'
    : activeDrag && isValidTarget && !isOrigin
      ? 'border border-dashed border-line-strong bg-raised/30'
      : 'border border-transparent';

  return (
    <section
      aria-label={STAGE_NAMES[stage]}
      data-board-column={stage}
      className={`flex h-full min-w-0 flex-col gap-2 transition-opacity duration-150 ${
        isLockedDuringDrag ? 'opacity-45' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col gap-0.5 px-1">
        <div className="flex items-center justify-between gap-2">
          <Text as="h2" variant="card">{STAGE_NAMES[stage]}</Text>
          {lockedBadge ? (
            <span className="rounded-chip bg-raised px-1.5 py-0.5 font-mono text-micro text-ink-3 shadow-ring">
              {lockedBadge}
            </span>
          ) : (
            <Text as="span" variant="caption" tone="muted" mono>{pieces.length}</Text>
          )}
        </div>
        <Text variant="caption" tone="muted">{HINTS[stage]}</Text>
      </div>

      <div
        className={`flex min-h-36 flex-1 flex-col gap-2 rounded-card p-1.5 -mx-1.5 transition-colors duration-150 ${laneClass}`}
      >
        {remaining.length === 0 && !showSlotHere && (
          <div className="px-2 py-4">
            <Text variant="caption" tone="faint">Nothing here yet.</Text>
          </div>
        )}

        {Array.from({ length: remaining.length + (showSlotHere ? 1 : 0) }).map((_, idx) => {
          if (showSlotHere && idx === slotIndex && activeDrag) {
            return (
              <motion.div
                key={`slot-${activeDrag.piece.id}`}
                layout="position"
                transition={CARD_SPRING}
                style={{ height: activeDrag.height }}
                className="rounded-card border border-dashed border-cta bg-cta-tint transition-colors"
                aria-hidden="true"
              />
            );
          }
          const cardIdx = showSlotHere && idx > slotIndex ? idx - 1 : idx;
          const p = remaining[cardIdx];
          if (!p) return null;
          return (
            <motion.div key={p.id} layout="position" transition={CARD_SPRING}>
              <PieceCard
                piece={p}
                db={props.db}
                today={props.today}
                changeId={props.marks.get(p.id)}
                onSelectChange={props.onSelectChange}
                onStep={props.onStep}
                onReorder={props.onReorder}
                onPointerDown={props.onCardPointerDown}
                shouldSuppressClick={props.shouldSuppressClick}
              />
            </motion.div>
          );
        })}
      </div>
      {props.footer}
    </section>
  );
}
