import { Trash2 } from 'lucide-react';
import { isHeading } from '../../domain/script';
import { Button, DragHandle, EditableText, FilmingNote, isCdeDrag, readDrag, RowTools } from '../../ui';
import { BlockExtras } from './BlockExtras';
import { lineId, type LinesProps } from './useScriptOps';

/**
 * The Doc style: a page of headings and paragraphs. Visual text shows as grey filming
 * notes (not for articles). Enter at the end of a line starts the next one.
 */
export function ScriptDoc({ notes, ...p }: LinesProps & { notes: boolean }) {
  const { script, ops } = p;
  return (
    <div className="flex flex-col gap-3">
      {script.blocks.map((b, i) => {
        const heading = isHeading(b);
        const label = heading ? `Heading ${b.section ?? ''}` : `Line ${i + 1}`;
        return (
          <div
            key={b.id}
            className="group -ml-9 flex gap-1"
            onFocus={() => p.setActive(b.id)}
            onDragOver={(e) => isCdeDrag(e) && e.preventDefault()}
            onDrop={(e) => {
              const item = readDrag(e);
              if (item?.kind === 'row') ops.drop(item.id, i);
            }}
          >
            <div className="w-8">
              <RowTools>
                <DragHandle id={b.id} label={label} onMove={(d) => ops.move(b.id, d)} />
                <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Delete ${label}`} onClick={() => ops.remove(b.id)} />
              </RowTools>
            </div>
            <div className={`flex min-w-0 flex-1 flex-col gap-1.5 ${heading && i > 0 ? 'pt-4' : ''}`}>
              {heading ? (
                <EditableText id={lineId(b.id)} label="Heading" size="section" value={b.section ?? ''} onCommit={(t) => ops.set(b.id, { section: t })} onEnterAtEnd={() => ops.addAfter(b.id)} />
              ) : (
                <EditableText
                  id={lineId(b.id)}
                  label={label}
                  size="reading-lg"
                  value={b.audio}
                  placeholder="Write, or press Enter for a new line"
                  change={b.change?.kind}
                  onCommit={(t) => ops.set(b.id, { audio: t })}
                  onEnterAtEnd={() => ops.addAfter(b.id)}
                />
              )}
              {/* A line's note shows when it has one, or while you're in that line, so you can add one. */}
              {notes && !heading && b.change?.kind !== 'delete' && (
                <div className={b.visual ? '' : 'hidden group-focus-within:block'}><FilmingNote label={`Filming note for line ${i + 1}`} value={b.visual ?? ''} onCommit={(t) => ops.set(b.id, { visual: t })} /></div>
              )}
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
            </div>
          </div>
        );
      })}
    </div>
  );
}
