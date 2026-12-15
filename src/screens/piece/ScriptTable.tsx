import { MessageSquare, Trash2 } from 'lucide-react';
import { isHeading, rowBlockIds } from '../../domain/script';
import { Button, DragHandle, EditableText, isCdeDrag, readDrag, Table, Td, Text, Th, TimeField, Tr } from '../../ui';
import { BlockExtras } from './BlockExtras';
import { ReviewButtons, RowText } from './RowText';
import { handleId, type LinesProps } from './useScriptOps';

/**
 * Two columns (Spoken Audio and Visual / B-Roll per row) and Timed (adds a time per row).
 * Highlights the Hook row subtly and keeps reading typography generous for teleprompter use.
 */
export function ScriptTable({ timed, times, byHand, ...p }: LinesProps & { timed: boolean; times: Map<string, { value: string; pinned: boolean }>; byHand: boolean }) {
  const { script, ops, selection } = p;
  const cols = timed ? 5 : 4;
  return (
    <Table
      label="Script"
      cols={timed ? ['w-10', 'w-16', '', 'w-1/3', 'w-18'] : ['w-10', '', 'w-1/3', 'w-18']}
      head={
        <>
          <Th><span className="sr-only">Select or move</span></Th>
          {timed && <Th>Time</Th>}
          <Th>Spoken Audio</Th>
          <Th>Visual / B-Roll</Th>
          <Th><span className="sr-only">Actions</span></Th>
        </>
      }
    >
      {p.rows.map((row) => {
        const b = row.block;
        const heading = row.kind === 'line' && isHeading(b);
        const isHook = b.id === p.hookId;
        const label = heading ? `Heading ${b.section ?? ''}` : `Line ${p.lineNumber(b.id)}`;
        const at = script.blocks.findIndex((x) => x.id === rowBlockIds(row)[0]);
        const selected = selection.selected.has(row.id);
        const pending = row.kind !== 'line';
        const drop = {
          onDragOver: (e: React.DragEvent) => isCdeDrag(e) && e.preventDefault(),
          onDrop: (e: React.DragEvent) => {
            const item = readDrag(e);
            if (item?.kind === 'row') ops.drop(item.id, at);
          },
        };
        const handle = (
          <Td>
            <DragHandle
              id={b.id}
              domId={handleId(row.id)}
              label={label}
              selected={selected}
              onToggle={(range) => selection.toggle(row.id, range)}
              onMove={(d) => ops.move(b.id, d)}
              onKeyDown={(e) => p.onHandleKey(e, row)}
            />
          </Td>
        );
        const tools = (
          <Td>
            {pending ? (
              <ReviewButtons row={row} p={p} />
            ) : (
              <span className="flex">
                {!heading && <Button size="sm" variant="ghost" icon={MessageSquare} aria-label={`Comment on ${label}`} onClick={() => p.setCommenting({ blockId: b.id, lines: [b.id] })} />}
                <Button size="sm" variant="destructive-ghost" icon={Trash2} aria-label={`Delete ${label}`} onClick={() => ops.removeRows([row])} />
              </span>
            )}
          </Td>
        );
        if (heading) {
          return (
            <Tr key={row.id} selected={selected} {...drop} onFocus={() => p.setActive(b.id)}>
              {handle}
              <Td colSpan={cols - 2}><RowText row={row} p={p} size="reading" inlineReview={false} /></Td>
              {tools}
            </Tr>
          );
        }
        const t = times.get(b.id);
        return (
          <Tr key={row.id} selected={selected} {...drop} onFocus={() => p.setActive(b.id)}>
            {handle}
            {timed && (
              <Td>
                {row.kind !== 'cut' && (
                  <TimeField
                    label={`Time for line ${p.lineNumber(b.id)}`}
                    value={t && (t.pinned || !byHand) ? t.value : ''}
                    pinned={!!t?.pinned}
                    onCommit={(value) => ops.set(b.id, { time: { value, pinned: true } })}
                  />
                )}
              </Td>
            )}
            <Td>
              {isHook && (
                <span className="mb-1 inline-flex rounded-tag bg-cta-tint px-1.5 py-0.5 font-mono text-micro font-medium text-cta">
                  Hook
                </span>
              )}
              <RowText row={row} p={p} size="reading" inlineReview={false} />
              <BlockExtras
                pieceId={p.pieceId}
                script={script}
                block={b}
                isHook={isHook}
                task={p.tasks.get(b.id)}
                taskChanged={p.changedTasks.has(p.tasks.get(b.id)?.id ?? '')}
                commenting={p.commenting?.blockId === b.id}
                commentLines={p.commenting?.lines}
                onDoneCommenting={() => p.setCommenting(undefined)}
                lineNumber={p.lineNumber}
              />
            </Td>
            <Td>
              {pending ? (
                b.visual && <Text variant="small" tone="muted">{b.visual}</Text>
              ) : (
                <EditableText
                  label={`Visual, line ${p.lineNumber(b.id)}`}
                  size="small"
                  tone="muted"
                  value={b.visual ?? ''}
                  placeholder="Visual / B-roll cue"
                  onCommit={(v) => ops.set(b.id, { visual: v })}
                />
              )}
            </Td>
            {tools}
          </Tr>
        );
      })}
    </Table>
  );
}
