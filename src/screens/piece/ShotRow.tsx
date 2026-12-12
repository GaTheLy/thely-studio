import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Shot, Task } from '../../domain/types';
import { useDeleteShot, useKeepTake, useResolveSuggestion, useUpsertShot } from '../../hooks/useDb';
import { AgentCaret, Button, Checkbox, DragHandle, EditableText, FramingSelect, isCdeDrag, Popover, Radio, readDrag, Suggestion, Td, Text, Tr } from '../../ui';

const FIELD_NAMES = { line: 'Line', description: 'Shot', framing: 'Framing' } as const;
export const SHOT_COLS = 6;

/** One shot. Every text cell is editable; editing makes it yours, so the agent can only suggest. */
export function ShotRow({ shot, n, task, taskChanged, onMove, onDrop }: { shot: Shot; n: number; task?: Task; taskChanged: boolean; onMove: (d: -1 | 1) => void; onDrop: (id: string) => void }) {
  const upsert = useUpsertShot();
  const remove = useDeleteShot();
  const keep = useKeepTake();
  const resolve = useResolveSuggestion();
  const [clipAnchor, setClipAnchor] = useState<HTMLElement | null>(null);
  const set = (patch: Partial<Shot>) => upsert.mutate({ id: shot.id, pieceId: shot.pieceId, ...patch });
  const kept = shot.takes.findIndex((t) => t.kept);
  const num = String(n).padStart(2, '0');

  return (
    <>
      <Tr
        onDragOver={(e) => isCdeDrag(e) && e.preventDefault()}
        onDrop={(e) => {
          const item = readDrag(e);
          if (item?.kind === 'row' && item.id !== shot.id) onDrop(item.id);
        }}
      >
        <Td>
          <span className="flex flex-col items-center">
            <DragHandle id={shot.id} label={`shot ${num}`} onMove={onMove} />
            <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Delete shot ${num}`} onClick={() => remove.mutate(shot.id)} />
          </span>
        </Td>
        <Td mono><span className="flex items-center gap-1 pt-1.5">{num}{shot.suggestion && <AgentCaret kind="suggested" />}</span></Td>
        <Td><div className="w-34"><FramingSelect label={`Framing, shot ${num}`} value={shot.framing} onChange={(framing) => set({ framing })} /></div></Td>
        <Td>
          {/* The line it covers, what to film, and where: stacked so the row fits beside the agent panel. */}
          <div className="flex min-w-40 flex-col gap-0.5">
            <EditableText label={`Line, shot ${num}`} size="small" tone="muted" value={shot.line} placeholder="Script line" onCommit={(line) => set({ line })} />
            <EditableText label={`Shot ${num}`} size="small" value={shot.description} placeholder="What to film" onCommit={(description) => set({ description })} />
            <span className="flex items-baseline gap-1">
              <Text as="span" variant="caption" tone="faint">At</Text>
              <EditableText label={`Where, shot ${num}`} size="caption" tone="muted" value={shot.location} placeholder="Where" onCommit={(location) => set({ location })} />
            </span>
            {task && (
              <span className="flex items-center gap-1 pt-1">
                {taskChanged && <AgentCaret />}
                <Text as="span" variant="caption" tone="muted">After posting: {task.title}</Text>
              </span>
            )}
          </div>
        </Td>
        <Td>
          {shot.takes.length === 0 ? (
            <span className="block pt-1.5"><Text as="span" variant="caption" tone="faint">Not shot yet</Text></span>
          ) : (
            <Button size="sm" variant="ghost" onClick={(e) => setClipAnchor(e.currentTarget)}>
              <span className="flex flex-col items-start">
                <span>{kept >= 0 ? `Take ${kept + 1} of ${shot.takes.length}` : `${shot.takes.length} takes`}</span>
                <Text as="span" variant="micro" tone="muted" mono>{shot.takes[kept]?.clip ?? 'None kept'}</Text>
              </span>
            </Button>
          )}
          {clipAnchor && (
            <Popover anchor={clipAnchor} title={`Takes for shot ${num}`} onClose={() => setClipAnchor(null)}>
              {shot.takes.map((t, i) => (
                <Radio key={t.id} name={`takes-${shot.id}`} checked={t.kept} onChange={() => keep.mutate({ shotId: shot.id, takeId: t.id })} label={<Text as="span" variant="small">Take {i + 1} · <Text as="span" variant="caption" tone="muted" mono>{t.clip} · {t.durationSec} s</Text></Text>} />
              ))}
            </Popover>
          )}
        </Td>
        <Td><span className="block pt-1.5"><Checkbox label={<span className="sr-only">Shot {num} done</span>} checked={shot.done} onChange={() => set({ done: !shot.done })} /></span></Td>
      </Tr>
      {shot.suggestion && (
        <Tr>
          <Td />
          <Td colSpan={SHOT_COLS - 1}>
            <div id={`suggestion-${shot.id}`} tabIndex={-1}>
              <Suggestion
                text={`${FIELD_NAMES[shot.suggestion.field]}: ${shot.suggestion.text}`}
                onAccept={() => shot.suggestion && resolve.mutate({ kind: 'shot', id: shot.suggestion.id, accept: true })}
                onDismiss={() => shot.suggestion && resolve.mutate({ kind: 'shot', id: shot.suggestion.id, accept: false })}
              />
            </div>
          </Td>
        </Tr>
      )}
    </>
  );
}
