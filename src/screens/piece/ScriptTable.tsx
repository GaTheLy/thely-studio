import { MessageSquare, Trash2 } from 'lucide-react';
import { isHeading } from '../../domain/script';
import { Button, DragHandle, EditableText, isCdeDrag, readDrag, Table, Td, Th, TimeField, Tr } from '../../ui';
import { BlockExtras } from './BlockExtras';
import { lineId, type LinesProps } from './useScriptOps';

/**
 * Two columns (Audio and Visual per row) and Timed (adds a time per row). Grey times are
 * estimated from reading speed; typing one pins it. "Set by hand" hides the estimates.
 */
export function ScriptTable({ timed, times, byHand, ...p }: LinesProps & { timed: boolean; times: Map<string, { value: string; pinned: boolean }>; byHand: boolean }) {
  const { script, ops } = p;
  const cols = timed ? 5 : 4;
  const drop = (i: number) => ({
    onDragOver: (e: React.DragEvent) => isCdeDrag(e) && e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      const item = readDrag(e);
      if (item?.kind === 'row') ops.drop(item.id, i);
    },
  });
  return (
    <Table
      label="Script"
      head={<><Th><span className="sr-only">Order</span></Th>{timed && <Th>Time</Th>}<Th>Audio</Th><Th>Visual</Th><Th><span className="sr-only">Actions</span></Th></>}
    >
      {script.blocks.flatMap((b, i) => {
        const label = isHeading(b) ? `Heading ${b.section ?? ''}` : `Row ${i + 1}`;
        const tools = (
          <Td>
            <span className="flex">
              {!isHeading(b) && <Button size="sm" variant="ghost" icon={MessageSquare} aria-label={`Comment on ${label}`} onClick={() => p.setCommenting(b.id)} />}
              <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Delete ${label}`} onClick={() => ops.remove(b.id)} />
            </span>
          </Td>
        );
        const handle = <Td><DragHandle id={b.id} label={label} onMove={(d) => ops.move(b.id, d)} /></Td>;
        if (isHeading(b)) {
          return [
            <Tr key={b.id} {...drop(i)} onFocus={() => p.setActive(b.id)}>
              {handle}
              <Td colSpan={cols - 2}>
                <EditableText id={lineId(b.id)} label="Heading" size="card" value={b.section ?? ''} onCommit={(t) => ops.set(b.id, { section: t })} onEnterAtEnd={() => ops.addAfter(b.id)} />
              </Td>
              {tools}
            </Tr>,
          ];
        }
        const t = times.get(b.id);
        const extras = (
          <BlockExtras
            pieceId={p.pieceId}
            script={script}
            block={b}
            isHook={b.id === p.hookId}
            task={p.tasks.get(b.id)}
            taskChanged={p.changedTasks.has(p.tasks.get(b.id)?.id ?? '')}
            commenting={p.commenting === b.id}
            onDoneCommenting={() => p.setCommenting(undefined)}
          />
        );
        return [
          <Tr key={b.id} {...drop(i)} onFocus={() => p.setActive(b.id)}>
            {handle}
            {timed && (
              <Td>
                {b.change?.kind !== 'delete' && (
                  <TimeField label={`Time for row ${i + 1}`} value={t && (t.pinned || !byHand) ? t.value : ''} pinned={!!t?.pinned} onCommit={(value) => ops.set(b.id, { time: { value, pinned: true } })} />
                )}
              </Td>
            )}
            <Td>
              <EditableText id={lineId(b.id)} label={`Audio, row ${i + 1}`} size="reading" value={b.audio} change={b.change?.kind} onCommit={(v) => ops.set(b.id, { audio: v })} onEnterAtEnd={() => ops.addAfter(b.id)} />
              {extras}
            </Td>
            <Td>
              {/* A line the agent wants cut has nothing to add a visual to. */}
              {(b.change?.kind !== 'delete' || b.visual) && (
                <EditableText label={`Visual, row ${i + 1}`} size="small" tone="muted" value={b.visual ?? ''} placeholder="What we see" change={b.visual ? b.change?.kind : undefined} onCommit={(v) => ops.set(b.id, { visual: v })} />
              )}
            </Td>
            {tools}
          </Tr>,
        ];
      })}
    </Table>
  );
}
