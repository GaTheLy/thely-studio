import { useMemo } from 'react';
import { checkPlacement, placeAt, placePiece, type Placement } from '../../domain/placement';
import type { Db, Format, ID, ISODate, Platform, PlanIdea, PlanSlot } from '../../domain/types';

/** One format ticked in Make it. No `publishDate` means "the date the planner suggests". */
export interface MakeItPick { format: Format; platforms: Platform[]; publishDate?: ISODate }
export interface MakeItRow extends MakeItPick { placement: Placement; check: ReturnType<typeof checkPlacement> }

/**
 * Where each ticked format would go: the planner's suggestion, or the date picked by hand,
 * with the week's capacity. Picks are placed in order, so two formats never share a suggested day.
 */
export function useMakeItDraft(db: Db, idea: { id?: ID; title: string; findIds: ID[] }, picks: MakeItPick[], today: ISODate): MakeItRow[] {
  return useMemo(() => {
    const taken: Omit<PlanSlot, 'id'>[] = [];
    return picks.map((pick) => {
      const req: PlanIdea = { title: idea.title || 'New idea', format: pick.format, platforms: pick.platforms, findIds: idea.findIds, ...(idea.id ? { ideaId: idea.id } : {}) };
      const placement = pick.publishDate ? placeAt(req, pick.publishDate, db, today) : placePiece(req, db, today, taken);
      const check = checkPlacement(placement, req, db, today, taken);
      taken.push(placement);
      return { ...pick, placement, check };
    });
  }, [db, idea.id, idea.title, idea.findIds, picks, today]);
}
