import { fmtDay, datePart, timePart, weekday } from './dates';
import type { ID, ISODateTime, Output, Task } from './types';

export interface LinkProblem {
  outputId: ID;
  targetId: ID;
  targetAt: ISODateTime;
  /** Suggested wording until the target is live, e.g. "out Friday at 19:00". */
  reword: string;
  /** Task to add the real link when the target goes out. */
  task: { title: string; due: ISODateTime };
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Outputs scheduled before the output they link to. A problem counts as handled
 * once there's an open task on the output due when the target goes out.
 */
export function linkOrderProblems(outputs: Output[], tasks: Task[] = []): LinkProblem[] {
  const byId = new Map(outputs.map((o) => [o.id, o]));
  const problems: LinkProblem[] = [];
  for (const o of outputs) {
    const target = o.linksTo ? byId.get(o.linksTo) : undefined;
    const targetAt = target?.scheduledAt;
    if (!target || !targetAt || !o.scheduledAt || o.scheduledAt >= targetAt) continue;
    const handled = tasks.some((t) => t.outputId === o.id && !t.done && t.due !== undefined && t.due >= targetAt);
    if (handled) continue;
    const day = datePart(targetAt);
    problems.push({
      outputId: o.id,
      targetId: target.id,
      targetAt,
      reword: `out ${DAY_NAMES[weekday(day)]} at ${timePart(targetAt)}`,
      task: { title: `Add the ${target.label} link to the ${o.label}`, due: targetAt },
    });
  }
  return problems;
}

export const linkProblemSummary = (p: LinkProblem, from: Output, to: Output) =>
  `The ${from.label} goes out before the ${to.label} it links to (${fmtDay(datePart(p.targetAt))}).`;
