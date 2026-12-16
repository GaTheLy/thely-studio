import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { canMoveStage } from '../../domain/board';
import type { Piece, Stage } from '../../domain/types';

export interface ActiveBoardDrag {
  piece: Piece;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  clientX: number;
  clientY: number;
  overStage: Stage | null;
  overValid: boolean;
  overIndex: number;
}

interface PendingDrag {
  piece: Piece;
  pointerId: number;
  startX: number;
  startY: number;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

const DRAG_THRESHOLD_PX = 6;
const EDGE_SCROLL_ZONE_PX = 76;
const EDGE_SCROLL_MAX_SPEED = 14;

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('button, input, textarea, select, [data-no-drag]'));
}

function hitTestBoard(
  container: HTMLElement | null,
  piece: Piece,
  clientX: number,
  clientY: number,
): { overStage: Stage | null; overValid: boolean; overIndex: number } {
  if (!container) return { overStage: null, overValid: false, overIndex: 0 };

  const columns = container.querySelectorAll<HTMLElement>('[data-board-column]');
  let matchedCol: HTMLElement | null = null;
  let matchedStage: Stage | null = null;

  for (const col of columns) {
    const rect = col.getBoundingClientRect();
    // Use generous horizontal hit-testing (plus vertical bounds of the board area)
    // so dragging below the last card in a column still targets that column cleanly.
    if (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top - 40) {
      matchedCol = col;
      matchedStage = (col.dataset.boardColumn as Stage | undefined) ?? null;
      break;
    }
  }

  if (!matchedCol || !matchedStage) {
    return { overStage: null, overValid: false, overIndex: 0 };
  }

  const overValid = matchedStage === piece.stage || canMoveStage(piece, matchedStage);
  if (!overValid) {
    return { overStage: matchedStage, overValid: false, overIndex: 0 };
  }

  const cards = Array.from(matchedCol.querySelectorAll<HTMLElement>('[data-board-card]')).filter(
    (el) => el.dataset.boardCard !== piece.id,
  );

  let overIndex = cards.length;
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    if (!card) continue;
    const rect = card.getBoundingClientRect();
    const midpoint = rect.top + rect.height / 2;
    if (clientY < midpoint) {
      overIndex = i;
      break;
    }
  }

  return { overStage: matchedStage, overValid: true, overIndex };
}

export function useBoardDrag(options: {
  scrollRef: RefObject<HTMLDivElement | null>;
  onDrop: (piece: Piece, targetStage: Stage, targetIndex: number) => void;
  onRejectedDrop: (piece: Piece, targetStage: Stage) => void;
}) {
  const { scrollRef, onDrop, onRejectedDrop } = options;
  const [activeDrag, setActiveDrag] = useState<ActiveBoardDrag | null>(null);

  const pendingRef = useRef<PendingDrag | null>(null);
  const activeRef = useRef<ActiveBoardDrag | null>(null);
  const suppressClickUntilRef = useRef(0);
  const onDropRef = useRef(onDrop);
  const onRejectedRef = useRef(onRejectedDrop);
  useEffect(() => {
    onDropRef.current = onDrop;
    onRejectedRef.current = onRejectedDrop;
  }, [onDrop, onRejectedDrop]);

  const endDrag = useCallback(() => {
    pendingRef.current = null;
    activeRef.current = null;
    setActiveDrag(null);
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
  }, []);

  const handleCardPointerDown = useCallback((piece: Piece, e: ReactPointerEvent<HTMLElement>) => {
    // Only primary mouse button or touch
    if (e.button !== 0) return;
    if (isInteractiveTarget(e.target)) return;

    const cardEl = e.currentTarget;
    const rect = cardEl.getBoundingClientRect();
    pendingRef.current = {
      piece,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      width: rect.width,
      height: rect.height,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
  }, []);

  const shouldSuppressClick = useCallback(() => Date.now() < suppressClickUntilRef.current, []);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const pending = pendingRef.current;
      if (pending && !activeRef.current) {
        const dx = e.clientX - pending.startX;
        const dy = e.clientY - pending.startY;
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;

        // Crossed drag threshold: activate smooth drag
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'grabbing';
        const hit = hitTestBoard(scrollRef.current, pending.piece, e.clientX, e.clientY);
        const next: ActiveBoardDrag = {
          piece: pending.piece,
          width: pending.width,
          height: pending.height,
          offsetX: pending.offsetX,
          offsetY: pending.offsetY,
          clientX: e.clientX,
          clientY: e.clientY,
          ...hit,
        };
        activeRef.current = next;
        setActiveDrag(next);
        return;
      }

      const current = activeRef.current;
      if (!current) return;

      const hit = hitTestBoard(scrollRef.current, current.piece, e.clientX, e.clientY);
      const next: ActiveBoardDrag = {
        ...current,
        clientX: e.clientX,
        clientY: e.clientY,
        ...hit,
      };
      activeRef.current = next;
      setActiveDrag(next);
    };

    const onPointerUp = () => {
      const current = activeRef.current;
      if (current) {
        suppressClickUntilRef.current = Date.now() + 250;
        const { piece, overStage, overValid, overIndex } = current;
        endDrag();
        if (overStage) {
          if (overValid) onDropRef.current(piece, overStage, overIndex);
          else onRejectedRef.current(piece, overStage);
        }
        return;
      }
      pendingRef.current = null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (activeRef.current || pendingRef.current)) {
        e.preventDefault();
        suppressClickUntilRef.current = Date.now() + 250;
        endDrag();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [endDrag, scrollRef]);

  // Smooth horizontal edge auto-scrolling while dragging near left/right edges of the board.
  const isDragging = activeDrag !== null;
  useEffect(() => {
    if (!isDragging) return;
    let rafId = 0;
    const tick = () => {
      const container = scrollRef.current;
      const current = activeRef.current;
      if (container && current) {
        const rect = container.getBoundingClientRect();
        let delta = 0;
        if (current.clientX < rect.left + EDGE_SCROLL_ZONE_PX) {
          const ratio = Math.max(0, (rect.left + EDGE_SCROLL_ZONE_PX - current.clientX) / EDGE_SCROLL_ZONE_PX);
          delta = -Math.ceil(ratio * EDGE_SCROLL_MAX_SPEED);
        } else if (current.clientX > rect.right - EDGE_SCROLL_ZONE_PX) {
          const ratio = Math.max(0, (current.clientX - (rect.right - EDGE_SCROLL_ZONE_PX)) / EDGE_SCROLL_ZONE_PX);
          delta = Math.ceil(ratio * EDGE_SCROLL_MAX_SPEED);
        }
        if (delta !== 0) {
          const prevScroll = container.scrollLeft;
          container.scrollLeft += delta;
          if (container.scrollLeft !== prevScroll) {
            const hit = hitTestBoard(container, current.piece, current.clientX, current.clientY);
            if (
              hit.overStage !== current.overStage ||
              hit.overValid !== current.overValid ||
              hit.overIndex !== current.overIndex
            ) {
              const updated: ActiveBoardDrag = { ...current, ...hit };
              activeRef.current = updated;
              setActiveDrag(updated);
            }
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isDragging, scrollRef]);

  return {
    activeDrag,
    handleCardPointerDown,
    shouldSuppressClick,
  };
}
