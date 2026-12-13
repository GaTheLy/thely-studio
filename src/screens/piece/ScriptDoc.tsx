import { Trash2 } from 'lucide-react';
import { isHeading, rowBlockIds } from '../../domain/script';
import { Button, DragHandle, FilmingNote, isCdeDrag, readDrag, RowTools, ScriptLine } from '../../ui';
import { BlockExtras } from './BlockExtras';
import { RowText } from './RowText';
import { handleId, type LinesProps } from './useScriptOps';

/**
 * The Doc style: headings and paragraphs, full width like the other styles. Visual text shows
 * as grey filming notes (not for articles). Each line's handle selects it or moves it.
 */
export function ScriptDoc({ notes, ...p }: LinesProps & { notes: boolean }) {
  const { script, ops, selection } = p;
  return (
    <div className="flex flex-col">
      {p.rows.map((row, i) => {
        const b = row.block;
        const heading = row.kind === 'line' && isHeading(b);
        const label = heading ? `Heading ${b.section ?? ''}` : `Line ${p.lineNumber(b.id)}`;
        const at = script.blocks.findIndex((x) => x.id === rowBlockIds(row)[0]);
        const selected = selection.selected.has(row.id);
        return (
          <ScriptLine
            key={row.id}
            selected={selected}
            onFocus={() => p.setActive(b.id)}
            onDragOver={(e) => isCdeDrag(e) && e.preventDefault()}
            onDrop={(e) => {
              const item = readDrag(e);
              if (item?.kind === 'row') ops.drop(item.id, at);
            }}
            gutter={
              <RowTools show={selected}>
                <DragHandle id={b.id} domId={handleId(row.id)} label={label} selected={selected} onToggle={(range) => selection.toggle(row.id, range)} onMove={(d) => ops.move(b.id, d)} onKeyDown={(e) => p.onHandleKey(e, row)} />
                <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Delete ${label}`} onClick={() => ops.removeRows([row])} />
              </RowTools>
            }
          >
            <div className={heading && i > 0 ? 'pt-4' : ''}><RowText row={row} p={p} size="reading-lg" inlineReview /></div>
            {/* A line's note shows when it has one, or while you're in that line, so you can add one. */}
            {notes && !heading && row.kind !== 'cut' && (
              <div className={b.visual ? '' : 'hidden group-focus-within:block'}>
                <FilmingNote label={`Filming note for line ${p.lineNumber(b.id)}`} value={b.visual ?? ''} onCommit={(t) => ops.set(b.id, { visual: t })} />
              </div>
            )}
            <BlockExtras
              pieceId={p.pieceId}
              script={script}
              block={b}
              isHook={b.id === p.hookId}
              task={p.tasks.get(b.id)}
              taskChanged={p.changedTasks.has(p.tasks.get(b.id)?.id ?? '')}
              commenting={p.commenting?.blockId === b.id}
              commentLines={p.commenting?.lines}
              onDoneCommenting={() => p.setCommenting(undefined)}
              lineNumber={p.lineNumber}
            />
          </ScriptLine>
        );
      })}
    </div>
  );
}
